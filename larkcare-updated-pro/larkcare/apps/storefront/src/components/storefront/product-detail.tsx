"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, FileText, Minus, Plus, ShieldCheck, ShoppingBag, Truck } from "lucide-react";
import { getCategoryForProduct, type Product } from "@/lib/catalog";
import { formatINR } from "@/lib/format";
import { ProductArt } from "@/components/storefront/product-art";
import { ProductCard } from "@/components/storefront/product-card";
import { useCart } from "@/components/storefront/cart-provider";

export function ProductDetail({ product, related }: { product: Product; related: Product[] }) {
  const [active, setActive] = useState(0);
  const minimum = product.moq ?? 1;
  const [quantity, setQuantity] = useState(minimum);
  const [flash, setFlash] = useState<"cart" | "quote" | null>(null);
  const { add, addQuote, error: cartError } = useCart();
  const [adding, setAdding] = useState(false);
  const [addFailed, setAddFailed] = useState(false);
  const router = useRouter();
  const category = getCategoryForProduct(product);
  const photo = product.images[Math.min(active, Math.max(0, product.images.length - 1))];
  const unit = product.unit ?? "unit";
  const set = (n: number) => setQuantity(Math.max(minimum, Math.floor(n) || minimum));
  const done = (k: "cart" | "quote") => { setFlash(k); window.setTimeout(() => setFlash(null), 1800); };
  const total = product.price !== null ? product.price * quantity : null;
  async function addToCart(checkout: boolean) {
    setAdding(true);
    setAddFailed(false);
    const added = await add(product, quantity);
    setAdding(false);
    if (!added) setAddFailed(true);
    else if (checkout) router.push("/checkout");
    else done("cart");
  }

  return <main><div className="page-shell product-detail-page">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/shop">Shop</Link><span>/</span><Link href={`/categories/${category?.slug}`}>{category?.name}</Link>{product.subcategory && <><span>/</span><Link href={`/categories/${category?.slug}?subcategory=${encodeURIComponent(product.subcategory)}`}>{product.subcategory}</Link></>}<span>/</span><span aria-current="page">{product.name}</span></nav>
    <div className="product-detail-grid">
      <div className="product-gallery">
        <div className="product-main-image">{photo ? <Image src={photo.src} unoptimized={!photo.src.startsWith("/")} alt={photo.alt} fill sizes="(max-width: 900px) 100vw, 52vw" priority className="detail-product-photo" /> : <ProductArt name={product.name} category={product.category} className="product-detail-art" />}</div>
        {product.images.length > 1 && <div className="gallery-thumbnails" role="group" aria-label="Product images">{product.images.map((p, i) => <button type="button" key={p.src} className={i === active ? "is-selected" : ""} aria-label={`Show image ${i + 1}`} aria-pressed={i === active} onClick={() => setActive(i)}><Image src={p.src} unoptimized={!p.src.startsWith("/")} alt="" fill sizes="90px" /></button>)}</div>}
        {!product.images.length && <div className="image-disclaimer">Product photography for this listing has not been added yet.</div>}
      </div>
      <div className="product-detail-copy">
        <Link href={`/categories/${category?.slug}`} className="product-detail-category">{category?.name}</Link>
        <h1>{product.name}</h1>
        {product.description && <p className="detail-description">{product.description}</p>}
        <div className="detail-price-block">
          {product.purchasable && product.price !== null
            ? <><strong>{formatINR(product.price)}</strong><small>per {unit.toLowerCase()} · listed price, shipping and taxes confirmed at checkout</small></>
            : <><strong>Request a quote</strong><small>This product is supplied against a quotation. Share your quantity and destination and our team will respond.</small></>}
        </div>
        <div className="detail-quantity-row">
          <div><span className="eyebrow">Quantity</span><small>{product.moq !== null ? `Minimum order ${product.moq.toLocaleString("en-IN")} ${unit.toLowerCase()}` : "Minimum order confirmed on enquiry"}</small></div>
          <div className="quantity-control"><button aria-label="Decrease quantity" onClick={() => set(quantity - 1)}><Minus size={15} /></button><input aria-label="Quantity" inputMode="numeric" value={quantity} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")))} /><button aria-label="Increase quantity" onClick={() => set(quantity + 1)}><Plus size={15} /></button></div>
        </div>
        {total !== null && product.purchasable && <p className="detail-line-total">Line total <strong>{formatINR(total)}</strong></p>}
        {product.purchasable ? <>
          <button className="button-primary detail-add-button" disabled={adding} onClick={() => void addToCart(false)}>{adding ? "Adding…" : flash === "cart" ? <><Check size={17} /> Added to cart</> : <><ShoppingBag size={17} /> Add to cart</>}</button>
          <button className="button-secondary detail-rfq-button" disabled={adding} onClick={() => void addToCart(true)}>Buy now <ArrowRight size={16} /></button>
          {addFailed && <p className="notice-warn" role="alert">{cartError ?? "Couldn’t add this item. Please try again."}</p>}
          <button className="pc-quote detail-quote-link" onClick={() => { addQuote(product, quantity); done("quote"); }}>{flash === "quote" ? "Added to quote list" : "Request quote for bulk pricing"}</button>
        </> : <>
          <button className="button-primary detail-add-button" onClick={() => { addQuote(product, quantity); done("quote"); }}>{flash === "quote" ? <><Check size={17} /> Added to quote list</> : <><FileText size={17} /> Add to quote list</>}</button>
          <Link href="/wholesale" className="button-secondary detail-rfq-button">Review and send quote request <ArrowRight size={16} /></Link>
        </>}
        <div className="detail-reassurance"><span><ShieldCheck size={16} /> Confirm specifications with our team</span><span><Truck size={16} /> Delivery confirmed at order</span></div>
      </div>
    </div>
    <section className="spec-section"><div className="spec-heading"><span className="eyebrow">Product information</span><h2>Details &amp; <em>specifications.</em></h2><p>As published in the Lark Care catalogue.</p></div>
      <div className="spec-table">{product.specifications.length ? product.specifications.map((s) => <div key={s.label}><span>{s.label}</span><strong>{s.value}</strong></div>) : <div><span>Specifications</span><strong>Contact Lark Care to confirm product details.</strong></div>}
        <div><span>Minimum order</span><strong>{product.moq !== null ? `${product.moq.toLocaleString("en-IN")} ${unit}` : "Confirm on enquiry"}</strong></div>
        {product.purchasable && product.price !== null && <div><span>Listed price</span><strong>{formatINR(product.price)} / {unit}</strong></div>}</div></section>
    {!!related.length && <section className="related-section"><div className="section-heading"><div><span className="eyebrow">Continue exploring</span><h2>Related <em>products.</em></h2><p>{product.subcategory ? `More from ${product.subcategory}` : `More from ${category?.name}`}</p></div><Link href={`/categories/${category?.slug}`} className="text-link">More in this category <ArrowRight size={15} /></Link></div><div className="product-grid product-grid-home">{related.map((item, i) => <ProductCard key={item.id} product={item} index={i} />)}</div></section>}
  </div></main>;
}
