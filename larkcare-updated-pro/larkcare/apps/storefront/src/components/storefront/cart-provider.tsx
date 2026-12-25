"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { applyProductChanges, type Product, type ProductChange } from "@/lib/catalog";
import { api, apiRequest, ApiError, auth, type CartItem, type SavedCart } from "@/lib/api";

export type Line = { product: Product; quantity: number };
type CartEdit = (items: CartItem[]) => CartItem[];

type CartContextValue = {
  /** Purchasable products only (published price). The server re-prices these at checkout. */
  lines: Line[]; count: number; subtotal: number;
  signedIn: boolean; loading: boolean; saving: boolean; error: string | null; reload: () => Promise<boolean>;
  add: (product: Product, quantity?: number) => Promise<boolean>;
  setQuantity: (slug: string, quantity: number) => Promise<boolean>;
  remove: (slug: string) => Promise<boolean>;
  clear: () => Promise<boolean>;
  clearPurchased: (purchased: CartItem[]) => Promise<boolean>;
  /** Quote list: any product, including quote-only ones. Submitted as an RFQ, never paid for online. */
  quote: Line[]; quoteCount: number;
  addQuote: (product: Product, quantity?: number) => void;
  setQuoteQuantity: (slug: string, quantity: number) => void; removeQuote: (slug: string) => void; clearQuote: () => void;
};
const CartContext = createContext<CartContextValue | null>(null);
const EMPTY: Line[] = [];
const toItems = (lines: Line[]): CartItem[] => lines.map(({ product, quantity }) => ({ slug: product.slug, quantity }));
const minimum = (p: Product) => p.moq ?? 1;
const quantityFor = (p: Product, value: number) => Math.max(minimum(p), Number.isSafeInteger(Math.floor(value)) ? Math.floor(value) : minimum(p));
const addItem = (items: CartItem[], product: Product, quantity: number) =>
  items.some(({ slug }) => slug === product.slug)
    ? items.map((item) => item.slug === product.slug ? { ...item, quantity: quantityFor(product, item.quantity + quantity) } : item)
    : [...items, { slug: product.slug, quantity: quantityFor(product, quantity) }];

function toLines(items: CartItem[], getProduct: (slug: string) => Product | undefined): Line[] {
  return items.flatMap(({ slug, quantity }) => {
    const product = getProduct(slug);
    return product ? [{ product, quantity }] : [];
  });
}

/** localStorage-backed external store. Reads both the new {slug, quantity} format and the legacy {product:{slug}, quantity} one. */
function createStore(key: string, accept: (p: Product) => boolean, getProduct: (slug: string) => Product | undefined) {
  let json = "";
  let snapshot: Line[] = EMPTY;
  const event = `${key}-change`;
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
          return [{ product, quantity: quantityFor(product, q) }];
        }) : EMPTY;
      } catch { snapshot = EMPTY; }
    }
    return snapshot;
  };
  const write = (fn: (c: Line[]) => Line[]) => {
    const next = fn(read());
    snapshot = next;
    json = JSON.stringify(toItems(next));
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
  return { read, subscribe, write, api };
}

export function CartProvider({ children, productChanges }: { children: React.ReactNode; productChanges: ProductChange[] }) {
  const pathname = usePathname();
  const [latest, setLatest] = useState<{ pathname: string; changes: ProductChange[] } | null>(null);
  useEffect(() => {
    if (pathname !== "/cart" && pathname !== "/checkout" && pathname !== "/wholesale") return;
    let active = true;
    apiRequest<{ products: ProductChange[] }>("/api/storefront/overrides", { cache: "no-store" }, null)
      .then(({ products }) => { if (active && (products.length || productChanges.length)) setLatest({ pathname, changes: products }); })
      .catch(() => { /* Keep the catalogue snapshot used to render this page. */ });
    return () => { active = false; };
  }, [pathname, productChanges]);
  const changes = latest?.pathname === pathname ? latest.changes : productChanges;
  const getProduct = useMemo(() => {
    const bySlug = new Map(applyProductChanges(changes).map((product) => [product.slug, product]));
    return (slug: string) => bySlug.get(slug);
  }, [changes]);
  const [cartStore, quoteStore] = useMemo(() => [
    createStore("lark-care-cart", (p) => p.purchasable, getProduct),
    createStore("lark-care-quote", () => true, getProduct),
  ], [getProduct]);
  const guest = useSyncExternalStore(cartStore.subscribe, cartStore.read, () => EMPTY);
  const quote = useSyncExternalStore(quoteStore.subscribe, quoteStore.read, () => EMPTY);
  const token = useSyncExternalStore(auth.subscribe, auth.get, () => undefined);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const [saved, setSaved] = useState<{ token: string; lines: Line[] } | null>(null);
  const [status, setStatus] = useState<{ token: string | null; saving: boolean; error: string | null } | null>(null);

  const run = useCallback((session: string | null, edit?: CartEdit): Promise<boolean> => {
    if (auth.get() !== session) return Promise.resolve(false);
    if (!session) {
      if (edit) cartStore.write((lines) => toLines(edit(toItems(lines)), getProduct));
      return Promise.resolve(true);
    }
    const task = queue.current.then(async () => {
      if (auth.get() !== session) return false;
      const guestSnapshot = edit ? EMPTY : cartStore.read();
      setStatus({ token: session, saving: Boolean(edit || guestSnapshot.length), error: null });
      const show = (cart: SavedCart) => {
        if (auth.get() === session) setSaved({ token: session, lines: toLines(cart.items, getProduct) });
      };
      try {
        let current = await api.savedCart(session);
        show(current);
        const merge = (items: CartItem[]) => {
          const merged = new Map(items.map((item) => [item.slug, item.quantity]));
          for (const { product, quantity } of guestSnapshot) merged.set(product.slug, Math.max(quantity, merged.get(product.slug) ?? 0));
          return Array.from(merged, ([slug, quantity]) => ({ slug, quantity }));
        };
        if (edit || guestSnapshot.length) {
          const update = edit ?? merge;
          const commit = () => api.saveCart({ revision: current.revision, items: update(current.items) }, session);
          if (auth.get() !== session) return false;
          try { current = await commit(); }
          catch (error) {
            if (!(error instanceof ApiError) || error.code !== "CART_CHANGED") throw error;
            current = await api.savedCart(session);
            show(current);
            if (auth.get() !== session) return false;
            current = await commit();
          }
          show(current);
          if (guestSnapshot.length && auth.get() === session && cartStore.read() === guestSnapshot) cartStore.api.clear();
        }
        if (auth.get() !== session) return false;
        setStatus({ token: session, saving: false, error: null });
        return true;
      } catch (error) {
        if (auth.get() !== session) return false;
        if (error instanceof ApiError && error.status === 401) auth.clear();
        else {
          const detail = error instanceof ApiError && error.code === "CART_INVALID"
            ? (error.details as { message: string }[] | undefined)?.map(({ message }) => message).join(". ")
            : null;
          setStatus({ token: session, saving: false, error: detail || (error instanceof Error ? error.message : "Could not save your cart.") });
        }
        return false;
      }
    });
    queue.current = task;
    return task;
  }, [cartStore, getProduct]);

  const reload = useCallback(() => run(token ?? null), [run, token]);
  useEffect(() => {
    if (token) void reload();
  }, [token, reload]);

  const lines = token ? (saved?.token === token ? saved.lines : EMPTY) : guest;
  const error = status && status.token === token ? status.error : null;
  const value: CartContextValue = {
    lines, count: lines.reduce((n, l) => n + l.quantity, 0), subtotal: lines.reduce((n, l) => n + (l.product.price ?? 0) * l.quantity, 0),
    signedIn: Boolean(token), loading: token === undefined || Boolean(token && saved?.token !== token && !error),
    saving: Boolean(status?.token === token && status?.saving), error, reload,
    add: (product, quantity = 1) => {
      if (!product.purchasable) { quoteStore.api.add(product, quantity); return Promise.resolve(true); }
      if (token === null && auth.get() === null) {
        cartStore.api.add(product, quantity);
        return Promise.resolve(true);
      }
      return run(token ?? null, (items) => addItem(items, product, quantity));
    },
    setQuantity: (slug, quantity) => run(token ?? null, (items) => {
      const product = getProduct(slug);
      return product ? items.map((item) => item.slug === slug ? { ...item, quantity: quantityFor(product, quantity) } : item) : items;
    }),
    remove: (slug) => run(token ?? null, (items) => items.filter((item) => item.slug !== slug)),
    clear: () => run(token ?? null, () => []),
    clearPurchased: (purchased) => run(token ?? null, (items) => items.filter((item) => !purchased.some((line) => line.slug === item.slug && line.quantity === item.quantity))),
    quote, quoteCount: quote.length,
    addQuote: (product, quantity = 1) => quoteStore.api.add(product, quantity),
    setQuoteQuantity: quoteStore.api.set, removeQuote: quoteStore.api.remove, clearQuote: quoteStore.api.clear,
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
