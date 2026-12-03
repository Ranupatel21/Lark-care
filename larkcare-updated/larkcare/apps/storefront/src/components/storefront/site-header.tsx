"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDownRight, ArrowRight, ChevronDown, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { categories } from "@/lib/catalog";
import { useCart } from "@/components/storefront/cart-provider";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const { count } = useCart();
  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(`/shop${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
    setSearchOpen(false);
  };

  return <>
    <div className="announcement-bar"><span>Thoughtful sourcing. Careful service.</span><Link href="/wholesale">Request a quote <ArrowRight size={13} /></Link></div>
    <header className="site-header sticky top-0 z-50">
      <div className="site-header-main page-shell">
        <button aria-label="Open menu" className="header-icon mobile-menu-trigger" onClick={() => setMobileOpen(true)}><Menu size={21} /></button>
        <Link href="/" className="brand-lockup" aria-label="Lark Care home"><Image unoptimized className="brand-logo" src="/lark-care-official-logo.jpeg" alt="Lark Care India — Care that puts life first" width={118} height={118} priority /></Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          <div className="nav-mega-wrap" onMouseEnter={() => setMenuOpen(true)} onMouseLeave={() => setMenuOpen(false)}>
            <button className={`nav-link ${menuOpen ? "is-active" : ""}`} onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen}>Shop <ChevronDown size={14} /></button>
            {menuOpen && <div className="mega-menu"><div className="mega-intro"><span className="eyebrow">The catalogue</span><h3>Considered essentials<br />for better care.</h3><Link className="text-link" href="/shop">Explore all products <ArrowRight size={14} /></Link></div><div className="mega-categories">{categories.slice(0, 8).map((category) => <Link key={category.slug} href={`/categories/${category.slug}`}><span>{category.name}</span><ArrowDownRight size={14} /></Link>)}</div><div className="mega-feature"><span className="eyebrow">For your organisation</span><p>Looking for a dependable supply partner?</p><Link href="/wholesale">Request a quote <ArrowRight size={14} /></Link></div></div>}
          </div>
          <Link className="nav-link" href="/about">Our story</Link><Link className="nav-link" href="/wholesale">Request a quote</Link><Link className="nav-link" href="/contact">Contact</Link>
        </nav>
        <div className="header-actions"><button className="header-icon" aria-label="Search products" onClick={() => setSearchOpen((open) => !open)}><Search size={19} /></button><Link href="/account" className="header-icon" aria-label="Account"><User size={19} /></Link><Link href="/cart" className="header-icon cart-link" aria-label={`Cart with ${count} items`}><ShoppingBag size={19} /><span>Cart</span><span className="cart-count">{count}</span></Link></div>
      </div>
      {searchOpen && <div className="search-panel"><form onSubmit={submitSearch} className="page-shell search-form"><Search size={19} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, categories..." aria-label="Search products" /><button type="submit">Search <ArrowRight size={15} /></button><button type="button" aria-label="Close search" className="header-icon" onClick={() => setSearchOpen(false)}><X size={18} /></button></form><div className="page-shell search-note">Try: nebulizer · catheter · glucose monitor</div></div>}
    </header>
    {mobileOpen && <div className="mobile-menu-backdrop" onClick={() => setMobileOpen(false)}><div className="mobile-menu" onClick={(event) => event.stopPropagation()}><div className="mobile-menu-head"><Link href="/" className="brand-lockup" onClick={() => setMobileOpen(false)} aria-label="Lark Care home"><Image unoptimized className="brand-logo" src="/lark-care-official-logo.jpeg" alt="Lark Care India — Care that puts life first" width={118} height={118} /></Link><button aria-label="Close menu" className="header-icon" onClick={() => setMobileOpen(false)}><X /></button></div><Link className="mobile-main-link" href="/shop" onClick={() => setMobileOpen(false)}>Shop all products <ArrowRight size={16} /></Link><p className="eyebrow">Browse categories</p><div className="mobile-category-list">{categories.map((category) => <Link key={category.slug} href={`/categories/${category.slug}`} onClick={() => setMobileOpen(false)}>{category.name}<ArrowDownRight size={14} /></Link>)}</div><div className="mobile-foot-links"><Link href="/about" onClick={() => setMobileOpen(false)}>Our story</Link><Link href="/wholesale" onClick={() => setMobileOpen(false)}>Request a quote</Link><Link href="/contact" onClick={() => setMobileOpen(false)}>Contact</Link></div></div></div>}
  </>;
}
