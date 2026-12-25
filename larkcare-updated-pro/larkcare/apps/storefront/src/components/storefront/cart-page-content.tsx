"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, FileText, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { ProductArt } from "@/components/storefront/product-art";
import { useCart } from "@/components/storefront/cart-provider";
import { usePricing } from "@/components/storefront/use-pricing";
import { formatINR, formatPaise } from "@/lib/format";

export function CartPageContent() {
  const { lines, subtotal, remove, setQuantity, clear, quote, removeQuote, setQuoteQuantity, clearQuote, signedIn, loading: cartLoading, saving, error: cartError, reload } = useCart();
  const { pricing, error, loading } = usePricing(lines);
  const pricedLines = new Map(pricing?.lines.map((line) => [line.productSlug, line]));
  const cartNotice = cartError
    ? <div className="cart-feedback notice-warn" role="alert"><span>{cartError}</span><button className="text-link" disabled={saving} onClick={() => void reload()}>Reload cart</button></div>
    : cartLoading ? <p className="checkout-note" role="status">Loading your cart…</p> : null;

  return <div className="cart-stack">
    {cartNotice}
    {!cartLoading && !cartError && !lines.length && !quote.length && <div className="empty-cart"><div className="empty-cart-icon"><ShoppingBag size={28} strokeWidth={1.3} /></div><h2>Your cart is <em>empty.</em></h2><p>Browse products to add items to your cart or quote list.</p><Link href="/shop" className="button-primary">Explore products <ArrowRight size={16} /></Link></div>}
    {!!lines.length && <div className="cart-layout"><div className="cart-lines">
      <div className="cart-section-title"><h2>Ready to order</h2><span>{saving ? "Saving cart…" : `${lines.length} ${lines.length === 1 ? "product" : "products"}`}</span></div>
      {lines.map(({ product, quantity }) => {
        const line = pricedLines.get(product.slug);
        const photo = product.images[0];
        const unitPrice = line ? formatPaise(line.unitPricePaise) : formatINR(product.price ?? 0);
        return <div className="cart-line" key={product.slug}>
          <Link href={`/products/${product.slug}`} className="cart-line-art" aria-label={`View ${product.name}`}>
            {photo ? <Image src={photo.src} unoptimized={!photo.src.startsWith("/")} alt="" fill sizes="74px" /> : <ProductArt name={product.name} category={product.category} />}
          </Link>
          <div className="cart-line-copy"><Link href={`/products/${product.slug}`}>{product.name}</Link><small>{unitPrice} / {line?.unit ?? product.unit ?? "unit"} · minimum {product.moq ?? 1}</small></div>
          <div className="quantity-control cart-quantity">
            <button aria-label={`Decrease ${product.name} quantity`} disabled={saving || quantity <= (product.moq ?? 1)} onClick={() => void setQuantity(product.slug, quantity - 1)}><Minus size={14} /></button>
            <input key={quantity} aria-label={`${product.name} quantity`} inputMode="numeric" defaultValue={quantity} disabled={saving}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
              onBlur={(event) => {
                const input = event.currentTarget;
                const next = /^\d+$/.test(input.value) ? Number(input.value) : quantity;
                input.value = String(quantity);
                if (next !== quantity && Number.isSafeInteger(next)) void setQuantity(product.slug, next);
              }} />
            <button aria-label={`Increase ${product.name} quantity`} disabled={saving} onClick={() => void setQuantity(product.slug, quantity + 1)}><Plus size={14} /></button>
          </div>
          <div className="cart-price">{line ? formatPaise(line.lineTotalPaise) : formatINR((product.price ?? 0) * quantity)}</div>
          <button className="cart-remove" aria-label={`Remove ${product.name}`} disabled={saving} onClick={() => void remove(product.slug)}><Trash2 size={16} /></button>
        </div>;
      })}
      <div className="cart-actions-row"><Link href="/shop" className="text-link">Continue browsing <ArrowRight size={14} /></Link><button disabled={saving} onClick={() => void clear()}>Clear cart</button></div>
    </div>
    <aside className="cart-summary"><h2>Order <em>summary.</em></h2>
      <div className="summary-row"><span>Subtotal</span><strong>{formatINR(pricing ? pricing.subtotalPaise / 100 : subtotal)}</strong></div>
      <div className="summary-row"><span>Shipping</span><strong>{pricing ? (pricing.shippingConfigured ? (pricing.shippingPaise ? formatPaise(pricing.shippingPaise) : "Free") : "Confirmed at dispatch") : "—"}</strong></div>
      {pricing?.taxConfigured && <div className="summary-row"><span>Tax</span><strong>{formatPaise(pricing.taxPaise)}</strong></div>}
      <div className="summary-total"><span>Total</span><strong>{pricing ? formatPaise(pricing.totalPaise) : formatINR(subtotal)}</strong></div>
      {error && <p className="notice-warn" role="alert">{error.code === "NETWORK" ? "Live totals are unavailable right now, so the figure above is an estimate. The final amount is always confirmed by our server at payment." : error.message}</p>}
      {loading && <small role="status">Checking prices…</small>}
      {pricing && !saving
        ? <Link href="/checkout" className="button-primary">Proceed to checkout <ArrowRight size={16} /></Link>
        : <button type="button" className="button-primary" disabled>Proceed to checkout <ArrowRight size={16} /></button>}
      <small>Secure checkout with Razorpay.</small>
      {!signedIn && <small><Link href="/account">Sign in</Link> to save your cart across devices.</small>}</aside></div>}

    {!!quote.length && <section className="quote-panel"><div className="cart-section-title"><h2>Quote list</h2><span>Quote requests are answered by our team; these items are not paid for online</span></div>
      {quote.map(({ product, quantity }) => <div className="quote-row" key={product.slug}><Link href={`/products/${product.slug}`}>{product.name}</Link><small>{product.moq !== null ? `MOQ ${product.moq}` : "MOQ on enquiry"}</small>
        <div className="quantity-control"><button aria-label="Decrease" disabled={quantity <= (product.moq ?? 1)} onClick={() => setQuoteQuantity(product.slug, quantity - 1)}><Minus size={14} /></button><input aria-label={`${product.name} quote quantity`} inputMode="numeric" value={quantity} onChange={(e) => setQuoteQuantity(product.slug, Number(e.target.value.replace(/\D/g, "")))} /><button aria-label="Increase" onClick={() => setQuoteQuantity(product.slug, quantity + 1)}><Plus size={14} /></button></div>
        <button className="cart-remove" aria-label={`Remove ${product.name} from quote list`} onClick={() => removeQuote(product.slug)}><Trash2 size={16} /></button></div>)}
      <div className="cart-actions-row"><Link href="/wholesale" className="button-secondary"><FileText size={15} /> Request a quote for {quote.length} item{quote.length === 1 ? "" : "s"}</Link><button onClick={clearQuote}>Clear quote list</button></div></section>}
  </div>;
}
