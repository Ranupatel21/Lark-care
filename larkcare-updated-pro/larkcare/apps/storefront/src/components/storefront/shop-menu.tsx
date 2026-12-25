"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { categories, type CategoryBrandGroup } from "@/lib/catalog";
import { CategorySublinks } from "@/components/storefront/category-sublinks";

export function ShopMenu({ categoryBrands }: { categoryBrands: Record<string, CategoryBrandGroup[]> }) {
  const [open, setOpen] = useState(false);
  const [activeSlug, setActiveSlug] = useState(categories[0]?.slug ?? "");
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const categoryLink = useRef<HTMLAnchorElement>(null);
  const active = categories.find(category => category.slug === activeSlug);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return (
    <div
      ref={menu}
      className="nav-mega-wrap"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setOpen(true); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse" && !event.currentTarget.matches(":focus-within")) setOpen(false); }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        className={`nav-link ${open ? "is-active" : ""}`}
        type="button"
        onClick={(event) => setOpen(event.detail === 0 ? !open : true)}
        aria-controls="desktop-shop-categories"
        aria-expanded={open}
      >
        Shop <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="mega-menu shop-mega-menu" id="desktop-shop-categories">
          <div className="shop-mega-sidebar">
            <Link href="/shop" className="shop-mega-all" onClick={() => setOpen(false)}>Shop all products <ArrowRight size={15} /></Link>
            <ul aria-label="Product categories">
              {categories.map(category => (
                <li key={category.slug}>
                  <button
                    type="button"
                    className="shop-mega-category"
                    aria-expanded={activeSlug === category.slug}
                    aria-controls="shop-mega-subcategories"
                    onPointerEnter={(event) => { if (event.pointerType === "mouse") setActiveSlug(category.slug); }}
                    onFocus={() => setActiveSlug(category.slug)}
                    onClick={(event) => {
                      setActiveSlug(category.slug);
                      if (event.detail === 0) categoryLink.current?.focus();
                    }}
                  >
                    <span>{category.name}</span><ChevronRight size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {active && (
            <section className="shop-mega-panel" id="shop-mega-subcategories" aria-labelledby="shop-mega-heading">
              <div className="shop-mega-panel-head">
                <h2 id="shop-mega-heading">{active.name}</h2>
                <Link ref={categoryLink} href={`/categories/${active.slug}`} onClick={() => setOpen(false)}>
                  View category <ArrowRight size={14} />
                </Link>
              </div>
              <CategorySublinks category={active} brands={categoryBrands[active.slug] ?? []} onNavigate={() => setOpen(false)} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
