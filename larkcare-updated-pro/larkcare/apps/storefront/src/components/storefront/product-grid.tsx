"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Filter, Search, SlidersHorizontal, X } from "lucide-react";
import { categories, SORTS, type Product } from "@/lib/catalog";
import { ProductCard } from "@/components/storefront/product-card";

const PAGE_SIZE = 12;

type ProductGridProps = {
  initialProducts: Product[];
  initialQuery?: string;
  initialCategories?: string[];
  initialSubcategory?: string;
  initialSort?: string;
  initialAvailability?: "all" | "buy";
  initialPage?: number;
  showCategoryFilter?: boolean;
  subcategoryLabel?: string;
  showSubcategoryFilter?: boolean;
  brandSlug?: string;
};

function syncUrl(search: string, categorySlugs: string[], subcategory: string, sort: string, page: number, availability = "all") {
  const params = new URLSearchParams(window.location.search);
  const values: Record<string, string> = { q: search.trim(), category: categorySlugs.join(","), subcategory, sort: sort === "relevance" ? "" : sort, availability: availability === "buy" ? "buy" : "", page: page > 1 ? String(page) : "" };
  Object.entries(values).forEach(([key, value]) => value ? params.set(key, value) : params.delete(key));
  const query = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
}

export function ProductGrid({ initialProducts, initialQuery = "", initialCategories = [], initialSubcategory = "", initialSort = "relevance", initialAvailability = "all", initialPage = 1, showCategoryFilter = true, subcategoryLabel = "Subcategory", showSubcategoryFilter = true, brandSlug }: ProductGridProps) {
  const [search, setSearch] = useState(initialQuery);
  const [selectedCategories, setSelectedCategories] = useState(initialCategories);
  const [subcategory, setSubcategory] = useState(initialSubcategory);
  const [sort, setSort] = useState((SORTS as readonly string[]).includes(initialSort) ? initialSort : "relevance");
  const [availability, setAvailability] = useState(initialAvailability);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [mobileFilters, setMobileFilters] = useState(false);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const subcategories = [...new Set(initialProducts.flatMap((product) => product.subcategory ? [product.subcategory] : []))].sort();
  const hasPrices = initialProducts.some((product) => product.purchasable);
  const term = search.trim().toLowerCase();

  const filtered = useMemo(() => {
    const found = initialProducts.filter((product) => {
      const category = categories.find((item) => item.slug === product.category);
      return (!term || `${product.name} ${product.id} ${category?.name ?? ""} ${product.subcategory ?? ""}`.toLowerCase().includes(term))
        && (!selectedCategories.length || selectedCategories.includes(product.category))
        && (!subcategory || product.subcategory === subcategory)
        && (availability !== "buy" || product.purchasable);
    });
    if (sort === "moq") return [...found].sort((a, b) => (a.moq ?? 0) - (b.moq ?? 0));
    if (sort === "name") return [...found].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "price-asc" && hasPrices) return [...found].sort((a, b) => (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY));
    if (sort === "price-desc" && hasPrices) return [...found].sort((a, b) => (b.price ?? Number.NEGATIVE_INFINITY) - (a.price ?? Number.NEGATIVE_INFINITY));
    if (sort === "relevance" && term) {
      return [...found].sort((a, b) => {
        const score = (product: Product) => {
          const name = product.name.toLowerCase();
          const categoryName = categories.find((item) => item.slug === product.category)?.name.toLowerCase() ?? "";
          return name === term ? 3 : name.startsWith(term) ? 2 : name.includes(term) ? 1 : categoryName.includes(term) || product.subcategory?.toLowerCase().includes(term) ? 0 : -1;
        };
        return score(b) - score(a);
      });
    }
    return found;
  }, [availability, hasPrices, initialProducts, selectedCategories, sort, subcategory, term]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const shown = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const setSearchValue = (value: string) => { setSearch(value); setPage(1); syncUrl(value, selectedCategories, subcategory, sort, 1, availability); };
  const toggleCategory = (slug: string) => {
    const next = selectedCategories.includes(slug) ? selectedCategories.filter((item) => item !== slug) : [...selectedCategories, slug];
    setSelectedCategories(next); setPage(1); syncUrl(search, next, subcategory, sort, 1, availability);
  };
  const setSubcategoryValue = (value: string) => { setSubcategory(value); setPage(1); syncUrl(search, selectedCategories, value, sort, 1, availability); };
  const setSortValue = (value: string) => { setSort(value); setPage(1); syncUrl(search, selectedCategories, subcategory, value, 1, availability); };
  const setPageValue = (value: number) => { setPage(value); syncUrl(search, selectedCategories, subcategory, sort, value, availability); };
  const clearAll = () => { setSearch(""); setSelectedCategories([]); setSubcategory(""); setSort("relevance"); setAvailability("all"); setPage(1); syncUrl("", [], "", "relevance", 1, "all"); };
  const setAvailabilityValue = (value: "all" | "buy") => { setAvailability(value); setPage(1); syncUrl(search, selectedCategories, subcategory, sort, 1, value); };
  const closeMobileFilters = () => {
    setMobileFilters(false);
    window.requestAnimationFrame(() => filterTrigger.current?.focus());
  };
  const keepDialogFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { closeMobileFilters(); return; }
    if (event.key !== "Tab") return;
    const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  const categoryCounts = categories.map((category) => ({
    category,
    count: initialProducts.filter((product) => {
      const categoryName = category.name.toLowerCase();
      return product.category === category.slug && (!term || `${product.name} ${product.id} ${categoryName} ${product.subcategory ?? ""}`.toLowerCase().includes(term)) && (!subcategory || product.subcategory === subcategory);
    }).length,
  }));

  const filters = <>
    {showCategoryFilter && <div className="filter-block"><h3>Category</h3><div className="filter-options">{categoryCounts.filter(({ count, category }) => count > 0 || selectedCategories.includes(category.slug)).map(({ category, count }) => <label key={category.slug} className="filter-check"><input type="checkbox" checked={selectedCategories.includes(category.slug)} onChange={() => toggleCategory(category.slug)} /><span>{category.name}</span><small>{count}</small></label>)}</div></div>}
    <div className="filter-block"><h3>Availability</h3><label className="filter-check"><input type="checkbox" checked={availability === "buy"} onChange={(e) => setAvailabilityValue(e.target.checked ? "buy" : "all")} /><span>Available to buy online</span><small>{initialProducts.filter((p) => p.purchasable).length}</small></label></div>
    {showSubcategoryFilter && !!subcategories.length && <div className="filter-block"><h3>{subcategoryLabel}</h3><select className="filter-select" aria-label={subcategoryLabel} value={subcategory} onChange={(event) => setSubcategoryValue(event.target.value)}><option value="">All {subcategoryLabel === "Material" ? "materials" : "subcategories"}</option>{subcategories.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>}
    <button className="clear-filters" type="button" onClick={clearAll}>Clear all filters</button>
  </>;
  const hasActiveFilters = Boolean(search.trim() || selectedCategories.length || subcategory || availability === "buy");

  return <div className="listing-layout">
    <aside className="filter-sidebar" aria-label="Catalogue filters"><div className="filter-sidebar-head"><span className="eyebrow">Refine by</span><SlidersHorizontal size={17} /></div>{filters}</aside>
    <div className="listing-main"><div className="listing-tools"><label className="listing-search"><Search size={17} /><input value={search} onChange={(event) => setSearchValue(event.target.value)} placeholder="Search products, categories and subcategories" aria-label="Search products, categories and subcategories" />{search && <button type="button" aria-label="Clear search" onClick={() => setSearchValue("")}><X size={15} /></button>}</label><button ref={filterTrigger} type="button" className="mobile-filter-button" aria-expanded={mobileFilters} aria-controls="mobile-catalogue-filters" onClick={() => setMobileFilters(true)}><Filter size={16} /> Filters{hasActiveFilters && <span className="filter-active-dot" aria-label="Filters active" />}</button><div className="sort-wrap"><label htmlFor="catalogue-sort">Sort by</label><select id="catalogue-sort" aria-label="Sort products" value={sort} onChange={(event) => setSortValue(event.target.value)}><option value="relevance">Relevance</option><option value="name">Name: A to Z</option>{hasPrices && <><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></>}<option value="moq">Minimum order: low to high</option></select></div></div>
      {hasActiveFilters && <div className="active-filter-chips" aria-label="Active filters">{search.trim() && <button type="button" className="filter-chip" onClick={() => setSearchValue("")}>Search: {search.trim()} <X size={13} /></button>}{selectedCategories.map((slug) => <button type="button" className="filter-chip" key={slug} onClick={() => toggleCategory(slug)}>{categories.find((item) => item.slug === slug)?.name ?? slug}<X size={13} /></button>)}{subcategory && <button type="button" className="filter-chip" onClick={() => setSubcategoryValue("")}>{subcategory}<X size={13} /></button>}<button type="button" className="filter-chip-clear" onClick={clearAll}>Clear all</button></div>}
      <div className="listing-count-row"><p><strong>{filtered.length}</strong> {filtered.length === 1 ? "product" : "products"} <span>·</span> {filtered.filter((p) => p.purchasable).length} available to buy online</p></div>
      {shown.length ? <div className="product-grid">{shown.map((product, index) => <ProductCard key={product.id} product={product} index={index} brandSlug={brandSlug} />)}</div> : <div className="empty-results"><span className="eyebrow">No matching products</span><h3>Try a different search.</h3><p>{term ? `Nothing matched “${search.trim()}”. ` : ""}Search by product or category name, or clear your filters to browse the full catalogue — or send us a quote request for something specific.</p><button className="button-secondary" type="button" onClick={clearAll}>Clear search and filters</button></div>}
      {pages > 1 && <nav className="pagination" aria-label="Product pages"><button type="button" disabled={currentPage === 1} onClick={() => { setPageValue(currentPage - 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Previous</button><span aria-live="polite">Page {currentPage} of {pages}</span><button type="button" disabled={currentPage === pages} onClick={() => { setPageValue(currentPage + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Next</button></nav>}
    </div>
    {mobileFilters && <div className="filter-drawer-backdrop" onClick={closeMobileFilters}><div className="filter-drawer" id="mobile-catalogue-filters" role="dialog" aria-modal="true" aria-labelledby="mobile-filter-title" onClick={(event) => event.stopPropagation()} onKeyDown={keepDialogFocus}><div className="filter-drawer-head"><h2 id="mobile-filter-title">Filters</h2><button type="button" className="header-icon" aria-label="Close filters" autoFocus onClick={closeMobileFilters}><X /></button></div>{filters}<button type="button" className="button-primary filter-apply" onClick={closeMobileFilters}>Show {filtered.length} products</button></div></div>}
  </div>;
}
