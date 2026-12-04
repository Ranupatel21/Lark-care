"use client";

import Link from "next/link";
import { ArrowRight, FileText, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { ProductArt } from "@/components/storefront/product-art";
import { useCart } from "@/components/storefront/cart-provider";
import { usePricing } from "@/components/storefront/use-pricing";
import { formatINR, formatPaise } from "@/lib/format";

export function CartPageContent() {
  const { lines, subtotal, remove, setQuantity, clear, quote, removeQuote, setQuoteQuantity, clearQuote } = useCart();
  const { pricing, error, loading } = usePricing(lines);
  if (!lines.length && !quote.length) return <div className="empty-cart"><div className="empty-cart-icon"><ShoppingBag size={28} strokeWidth={1.3} /></div><span className="eyebrow">Your cart</span><h2>It’s looking a little <em>empty.</em></h2><p>Add products with a listed price to buy online, or build a quote list for everything else.</p><Link href="/shop" className="button-primary">Explore products <ArrowRight size={16} /></Link></div>;

  return <div className="cart-stack">
    {!!lines.length && <div className="cart-layout"><div className="cart-lines">
      <div className="cart-section-title"><h2>Ready to order</h2><span>Priced products you can pay for online</span></div>
      {lines.map(({ product, quantity }) => <div className="cart-line" key={product.slug}>
        <Link href={`/products/${product.slug}`} className="cart-line-art"><ProductArt name={product.name} category={product.category} /></Link>
        <div className="cart-line-copy"><Link href={`/products/${product.slug}`}>{product.name}</Link><small>{formatINR(product.price ?? 0)} / {product.unit ?? "unit"} · minimum {product.moq ?? 1}</small><button className="cart-remove-mobile" onClick={() => remove(product.slug)}><Trash2 size={14} /> Remove</button></div>
        <div className="quantity-control cart-quantity"><button aria-label={`Decrease ${product.name} quantity`} disabled={quantity <= (product.moq ?? 1)} onClick={() => setQuantity(product.slug, quantity - 1)}><Minus size={14} /></button><input aria-label={`${product.name} quantity`} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(product.slug, Number(e.target.value.replace(/\D/g, "")))} /><button aria-label={`Increase ${product.name} quantity`} onClick={() => setQuantity(product.slug, quantity + 1)}><Plus size={14} /></button></div>
        <div className="cart-price">{formatINR((product.price ?? 0) * quantity)}</div>
        <button className="cart-remove" aria-label={`Remove ${product.name}`} onClick={() => remove(product.slug)}><Trash2 size={16} /></button>
      </div>)}
      <div className="cart-actions-row"><Link href="/shop" className="text-link">Continue browsing <ArrowRight size={14} /></Link><button onClick={clear}>Clear cart</button></div>
    </div>
    <aside className="cart-summary"><h2>Order <em>summary.</em></h2>
      <div className="summary-row"><span>Subtotal</span><strong>{formatINR(pricing ? pricing.subtotalPaise / 100 : subtotal)}</strong></div>
      <div className="summary-row"><span>Shipping</span><strong>{pricing ? (pricing.shippingConfigured ? (pricing.shippingPaise ? formatPaise(pricing.shippingPaise) : "Free") : "Confirmed at dispatch") : "—"}</strong></div>
      {pricing?.taxConfigured && <div className="summary-row"><span>Tax</span><strong>{formatPaise(pricing.taxPaise)}</strong></div>}
      <div className="summary-total"><span>Total</span><strong>{pricing ? formatPaise(pricing.totalPaise) : formatINR(subtotal)}</strong></div>
      {error && <p className="notice-warn" role="alert">{error.code === "NETWORK" ? "Live totals are unavailable right now, so the figure above is an estimate. The final amount is always confirmed by our server at payment." : error.message}</p>}
      {loading && <small>Checking prices…</small>}
      <Link href="/checkout" className="button-primary" aria-disabled={Boolean(error && error.code !== "NETWORK")}>Proceed to checkout <ArrowRight size={16} /></Link>
      <small>Secure payment by Razorpay. Prices are re-checked by our server before you pay.</small></aside></div>}

    {!!quote.length && <section className="quote-panel"><div className="cart-section-title"><h2>Quote list</h2><span>Quote requests are answered by our team; these items are not paid for online</span></div>
      {quote.map(({ product, quantity }) => <div className="quote-row" key={product.slug}><Link href={`/products/${product.slug}`}>{product.name}</Link><small>{product.moq !== null ? `MOQ ${product.moq}` : "MOQ on enquiry"}</small>
        <div className="quantity-control"><button aria-label="Decrease" disabled={quantity <= (product.moq ?? 1)} onClick={() => setQuoteQuantity(product.slug, quantity - 1)}><Minus size={14} /></button><input aria-label={`${product.name} quote quantity`} inputMode="numeric" value={quantity} onChange={(e) => setQuoteQuantity(product.slug, Number(e.target.value.replace(/\D/g, "")))} /><button aria-label="Increase" onClick={() => setQuoteQuantity(product.slug, quantity + 1)}><Plus size={14} /></button></div>
        <button className="cart-remove" aria-label={`Remove ${product.name} from quote list`} onClick={() => removeQuote(product.slug)}><Trash2 size={16} /></button></div>)}
      <div className="cart-actions-row"><Link href="/wholesale" className="button-secondary"><FileText size={15} /> Request a quote for {quote.length} item{quote.length === 1 ? "" : "s"}</Link><button onClick={clearQuote}>Clear quote list</button></div></section>}
  </div>;
}
