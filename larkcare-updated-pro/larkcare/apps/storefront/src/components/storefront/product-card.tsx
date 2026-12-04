"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { ArrowUpRight, Check, FileText, Heart, ShoppingBag } from "lucide-react";
import { getCategoryForProduct, productSummary, type Product } from "@/lib/catalog";
import { formatINR } from "@/lib/format";
import { ProductArt } from "@/components/storefront/product-art";
import { useCart } from "@/components/storefront/cart-provider";
import { useWishlist } from "@/components/storefront/wishlist-store";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const category = getCategoryForProduct(product);
  const { add, addQuote } = useCart();
  const { saved, toggle } = useWishlist(product.id);
  const [flash, setFlash] = useState<"cart" | "quote" | null>(null);
  const photo = product.images[0];
  const summary = productSummary(product);
  const unit = product.unit ?? "unit";
  const mark = (kind: "cart" | "quote") => { setFlash(kind); window.setTimeout(() => setFlash(null), 1600); };

  return <article className="pc" style={{ animationDelay: `${Math.min(index * 30, 240)}ms` }}>
    <Link href={`/products/${product.slug}`} className="pc-media" aria-label={`View ${product.name}`}>
      {photo
        ? <Image src={photo.src} alt={photo.alt} fill sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw" className="pc-photo" />
        : <ProductArt name={product.name} category={product.category} className="pc-art" />}
      <span className="pc-open" aria-hidden="true"><ArrowUpRight size={16} /></span>
    </Link>
    <button className={`pc-save ${saved ? "is-saved" : ""}`} type="button" aria-label={saved ? `Remove ${product.name} from saved products` : `Save ${product.name}`} aria-pressed={saved} onClick={toggle}><Heart size={16} fill={saved ? "currentColor" : "none"} /></button>
    <div className="pc-body">
      <div className="pc-tax">
        <Link href={`/categories/${category?.slug}`}>{category?.shortName ?? "Catalogue"}</Link>
        {product.subcategory && <Link href={`/categories/${category?.slug}?subcategory=${encodeURIComponent(product.subcategory)}`}>{product.subcategory}</Link>}
      </div>
      <Link href={`/products/${product.slug}`} className="pc-title">{product.name}</Link>
      <p className="pc-summary">{summary ?? "Specifications available on request."}</p>
      <dl className="pc-meta">
        <div><dt>MOQ</dt><dd>{product.moq !== null ? `${product.moq.toLocaleString("en-IN")} ${unit}` : "On request"}</dd></div>
        <div><dt>Unit</dt><dd>{product.unit ?? "—"}</dd></div>
      </dl>
      <div className="pc-price">
        {product.purchasable && product.price !== null
          ? <><strong>{formatINR(product.price)}</strong><span>/ {unit} · listed price</span></>
          : <><strong className="pc-rfq">Request quote</strong><span>Pricing on enquiry</span></>}
      </div>
      <div className="pc-actions">
        {product.purchasable
          ? <button type="button" className="pc-btn pc-btn-primary" onClick={() => { add(product, product.moq ?? 1); mark("cart"); }} aria-label={`Add ${product.name} to cart (minimum ${product.moq ?? 1} ${unit})`}>{flash === "cart" ? <><Check size={15} /> Added</> : <><ShoppingBag size={15} /> Add to cart</>}</button>
          : <button type="button" className="pc-btn pc-btn-primary" onClick={() => { addQuote(product, product.moq ?? 1); mark("quote"); }}>{flash === "quote" ? <><Check size={15} /> Listed</> : <><FileText size={15} /> Add to quote</>}</button>}
        <Link href={`/products/${product.slug}`} className="pc-btn">View details</Link>
      </div>
      {product.purchasable && <button type="button" className="pc-quote" onClick={() => { addQuote(product, product.moq ?? 1); mark("quote"); }}>{flash === "quote" ? "Added to quote list" : "Request quote for bulk pricing"}</button>}
    </div>
  </article>;
}
