"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowRight, ChevronDown, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { CategorySublinks } from "@/components/storefront/category-sublinks";
import { ShopMenu } from "@/components/storefront/shop-menu";
import { categories, type CategoryBrandGroup } from "@/lib/catalog";
import { useCart } from "@/components/storefront/cart-provider";
import { BrandLockup } from "@/components/storefront/brand-lockup";

export function SiteHeader({ categoryBrands }: { categoryBrands: Record<string, CategoryBrandGroup[]> }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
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
        <button ref={mobileTrigger} type="button" aria-label="Open menu" aria-expanded={mobileOpen} aria-controls="mobile-shop-navigation" className="header-icon mobile-menu-trigger" onClick={() => setMobileOpen(true)}><Menu size={21} /></button>
        <BrandLockup priority />
        <nav className="desktop-nav" aria-label="Main navigation">
          <ShopMenu categoryBrands={categoryBrands} />
          <Link className="nav-link" href="/about">Our story</Link><Link className="nav-link" href="/wholesale">Request a quote</Link><Link className="nav-link" href="/contact">Contact</Link>
        </nav>
        <div className="header-actions"><button className="header-icon" aria-label="Search products" onClick={() => setSearchOpen((open) => !open)}><Search size={19} /></button><Link href="/account" className="header-icon" aria-label="Account"><User size={19} /></Link><Link href="/cart" className="header-icon cart-link" aria-label={`Cart with ${count} items`}><ShoppingBag size={19} /><span>Cart</span><span className="cart-count">{count}</span></Link></div>
      </div>
      {searchOpen && <div className="search-panel"><form onSubmit={submitSearch} className="page-shell search-form"><Search size={19} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, categories..." aria-label="Search products" /><button type="submit">Search <ArrowRight size={15} /></button><button type="button" aria-label="Close search" className="header-icon" onClick={() => setSearchOpen(false)}><X size={18} /></button></form><div className="page-shell search-note">Try: nebulizer · catheter · glucose monitor</div></div>}
    </header>
    {mobileOpen && (
      <div className="mobile-menu-backdrop" onClick={() => setMobileOpen(false)}>
        <nav id="mobile-shop-navigation" className="mobile-menu" aria-label="Mobile navigation" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          setMobileOpen(false);
          mobileTrigger.current?.focus();
        }}>
          <div className="mobile-menu-head">
            <BrandLockup onClick={() => setMobileOpen(false)} />
            <button type="button" aria-label="Close menu" className="header-icon" onClick={() => {
              setMobileOpen(false);
              mobileTrigger.current?.focus();
            }}><X /></button>
          </div>
          <Link className="mobile-main-link" href="/shop" onClick={() => setMobileOpen(false)}>Shop all products <ArrowRight size={16} /></Link>
          <div className="mobile-category-list">
            {categories.map(category => (
              <details key={category.slug} name="mobile-shop-category">
                <summary>{category.name}<ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="mobile-category-panel">
                  <Link className="mobile-category-all" href={`/categories/${category.slug}`} onClick={() => setMobileOpen(false)}>View category <ArrowRight size={14} /></Link>
                  <CategorySublinks category={category} brands={categoryBrands[category.slug] ?? []} onNavigate={() => setMobileOpen(false)} />
                </div>
              </details>
            ))}
          </div>
          <div className="mobile-foot-links">
            <Link href="/about" onClick={() => setMobileOpen(false)}>Our story</Link>
            <Link href="/wholesale" onClick={() => setMobileOpen(false)}>Request a quote</Link>
            <Link href="/contact" onClick={() => setMobileOpen(false)}>Contact</Link>
          </div>
        </nav>
      </div>
    )}
  </>;
}
