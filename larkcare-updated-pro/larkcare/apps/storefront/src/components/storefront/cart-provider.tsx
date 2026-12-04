"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { getProduct, type Product } from "@/lib/catalog";

export type Line = { product: Product; quantity: number };
type Stored = { slug: string; quantity: number };

type CartContextValue = {
  /** Purchasable products only (published price). The server re-prices these at checkout. */
  lines: Line[]; count: number; subtotal: number;
  add: (product: Product, quantity?: number) => "cart" | "quote";
  setQuantity: (slug: string, quantity: number) => void; remove: (slug: string) => void; clear: () => void;
  /** Quote list: any product, including quote-only ones. Submitted as an RFQ, never paid for online. */
  quote: Line[]; quoteCount: number;
  addQuote: (product: Product, quantity?: number) => void;
  setQuoteQuantity: (slug: string, quantity: number) => void; removeQuote: (slug: string) => void; clearQuote: () => void;
};
const CartContext = createContext<CartContextValue | null>(null);
const EMPTY: Line[] = [];

/** localStorage-backed external store. Reads both the new {slug, quantity} format and the legacy {product:{slug}, quantity} one. */
function createStore(key: string, accept: (p: Product) => boolean) {
  let json = "";
  let snapshot: Line[] = EMPTY;
  const event = `${key}-change`;
  const minimum = (p: Product) => p.moq ?? 1;
  const read = (): Line[] => {
    if (typeof window === "undefined") return EMPTY;
    const next = window.localStorage.getItem(key) ?? "[]";
    if (next !== json) {
      json = next;
      try {
        const parsed = JSON.parse(next) as unknown;
        snapshot = Array.isArray(parsed) ? parsed.flatMap((item: { slug?: unknown; product?: { slug?: unknown }; quantity?: unknown }) => {
          const slug = typeof item?.slug === "string" ? item.slug : typeof item?.product?.slug === "string" ? item.product.slug : null;
          const product = slug ? getProduct(slug) : undefined;
          if (!product || !accept(product)) return [];
          const q = Math.floor(Number(item.quantity));
          return [{ product, quantity: Math.max(minimum(product), Number.isFinite(q) ? q : 1) }];
        }) : EMPTY;
      } catch { snapshot = EMPTY; }
    }
    return snapshot;
  };
  const write = (fn: (c: Line[]) => Line[]) => {
    const next = fn(read());
    snapshot = next;
    json = JSON.stringify(next.map<Stored>((l) => ({ slug: l.product.slug, quantity: l.quantity })));
    window.localStorage.setItem(key, json);
    window.dispatchEvent(new Event(event));
  };
  const subscribe = (cb: () => void) => {
    window.addEventListener(event, cb); window.addEventListener("storage", cb);
    return () => { window.removeEventListener(event, cb); window.removeEventListener("storage", cb); };
  };
  const api = {
    add: (product: Product, q: number) => write((c) => c.some((l) => l.product.slug === product.slug)
      ? c.map((l) => (l.product.slug === product.slug ? { ...l, quantity: Math.max(minimum(product), l.quantity + q) } : l))
      : [...c, { product, quantity: Math.max(minimum(product), q) }]),
    set: (slug: string, q: number) => write((c) => c.map((l) => (l.product.slug === slug ? { ...l, quantity: Math.max(minimum(l.product), Math.floor(q) || minimum(l.product)) } : l))),
    remove: (slug: string) => write((c) => c.filter((l) => l.product.slug !== slug)),
    clear: () => write(() => []),
  };
  return { read, subscribe, api };
}

const cartStore = createStore("lark-care-cart", (p) => p.purchasable);
const quoteStore = createStore("lark-care-quote", () => true);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const lines = useSyncExternalStore(cartStore.subscribe, cartStore.read, () => EMPTY);
  const quote = useSyncExternalStore(quoteStore.subscribe, quoteStore.read, () => EMPTY);
  const value = useMemo<CartContextValue>(() => ({
    lines, count: lines.reduce((n, l) => n + l.quantity, 0), subtotal: lines.reduce((n, l) => n + (l.product.price ?? 0) * l.quantity, 0),
    add: (product, quantity = 1) => {
      // Quote-only products can never enter the payable cart.
      if (!product.purchasable) { quoteStore.api.add(product, quantity); return "quote"; }
      cartStore.api.add(product, quantity); return "cart";
    },
    setQuantity: cartStore.api.set, remove: cartStore.api.remove, clear: cartStore.api.clear,
    quote, quoteCount: quote.length,
    addQuote: (product, quantity = 1) => quoteStore.api.add(product, quantity),
    setQuoteQuantity: quoteStore.api.set, removeQuote: quoteStore.api.remove, clearQuote: quoteStore.api.clear,
  }), [lines, quote]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
