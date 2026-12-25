"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BedDouble, ChevronDown, Droplets, FlaskConical, HeartPulse, PackageCheck, Scissors, Stethoscope, Syringe } from "lucide-react";
import { type Category, type CategoryBrandGroup, type Product } from "@/lib/catalog";
import { CategorySublinks } from "@/components/storefront/category-sublinks";
import { ProductCard } from "@/components/storefront/product-card";

const categoryIcons = {
  "surgical-disposable-products": PackageCheck,
  "surgical-sutures": Scissors,
  "diagnostic-products": FlaskConical,
  "home-healthcare-products": HeartPulse,
  "surgical-disposable-syringes": Syringe,
  "urology-nephrology-surgical-disposables": Droplets,
  "machine-biochemistry": FlaskConical,
  "hospital-furniture": BedDouble,
};

type Shelf = { category: Category; count: number; previews: Product[]; brands: CategoryBrandGroup[] };

export function HomeProductShowcase({ shelves, buyable }: { shelves: Shelf[]; buyable: Product[] }) {
  const [selection, setSelection] = useState("featured");
  const shelf = shelves.find(({ category }) => category.slug === selection);
  const listing = selection === "buy" ? buyable : shelf?.previews ?? shelves.flatMap(({ previews }) => previews.slice(0, 1));
  const href = shelf ? `/categories/${shelf.category.slug}` : selection === "buy" ? "/shop?availability=buy" : "/shop";
  const filters = [
    { key: "featured", label: "Featured" },
    ...(buyable.length ? [{ key: "buy", label: "Buy online" }] : []),
    ...shelves.map(({ category }) => ({ key: category.slug, label: category.shortName })),
  ];

  return (
    <section className="home-showcase section-pad" id="home-products" aria-labelledby="home-products-title">
      <div className="page-shell">
        <div className="section-heading home-showcase-heading">
          <h2 id="home-products-title">Explore the <em>catalogue.</em></h2>
          <Link className="text-link" href={href}>{shelf || selection === "buy" ? "View all results" : "Shop all products"} <ArrowRight size={16} /></Link>
        </div>
        <div className="home-product-filters" aria-label="Filter featured products" role="group">
          {filters.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={selection === key} onClick={() => setSelection(key)}>{label}</button>
          ))}
        </div>
        <p className="sr-only" role="status">{listing.length} products shown for {filters.find(({ key }) => key === selection)?.label}</p>
        <div className="product-grid home-product-grid">
          {listing.map((product, index) => <ProductCard key={product.slug} product={product} index={index} compact />)}
        </div>
      </div>
    </section>
  );
}

function HomeCategory({ category, count, brands }: Pick<Shelf, "category" | "count" | "brands">) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const Icon = categoryIcons[category.slug as keyof typeof categoryIcons] ?? Stethoscope;
  const panelId = `home-subcategories-${category.slug}`;
  const hasLinks = brands.length > 0 || category.subcategories.length > 0;

  return (
    <div
      className={`home-category ${open ? "is-open" : ""}`}
      onPointerEnter={(event) => { if (event.pointerType === "mouse" && hasLinks) setOpen(true); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse" && !event.currentTarget.matches(":focus-within")) setOpen(false); }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="home-category-main">
        <Link className="home-category-link" href={`/categories/${category.slug}`}>
          <span className="home-category-icon"><Icon size={21} strokeWidth={1.65} aria-hidden="true" /></span>
          <span>
            <strong>{category.name}</strong>
            <small>{count} {count === 1 ? "product" : "products"}</small>
          </span>
          <ArrowUpRight className="home-category-arrow" size={15} aria-hidden="true" />
        </Link>
        {hasLinks && (
          <button ref={toggle} className="home-category-toggle" aria-label={`Subcategories for ${category.name}`} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} type="button">
            <ChevronDown size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      {hasLinks && (
        <div className="home-category-panel" id={panelId} hidden={!open}>
          <CategorySublinks category={category} brands={brands} onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

export function HomeCategoryGrid({ shelves }: { shelves: Shelf[] }) {
  return (
    <section className="home-category-section section-pad" aria-labelledby="home-category-title">
      <div className="page-shell">
        <div className="section-heading">
          <h2 id="home-category-title">Shop by <em>category.</em></h2>
          <Link className="text-link" href="/shop">Browse all categories <ArrowRight size={16} /></Link>
        </div>
        <div className="home-category-grid">
          {shelves.map(({ category, count, brands }) => <HomeCategory key={category.slug} category={category} count={count} brands={brands} />)}
        </div>
      </div>
    </section>
  );
}
