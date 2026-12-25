import type { Metadata } from "next";
import { PageIntro } from "@/components/storefront/page-intro";
import { ProductGrid } from "@/components/storefront/product-grid";
import { parseCatalogQuery } from "@/lib/catalog";
import { loadProducts } from "@/lib/live-catalog";

export const metadata: Metadata = { title: "Shop the catalogue", description: "Browse all Lark Care medical supplies by category. Buy listed-price products online or request a quotation.", alternates: { canonical: "/shop" } };

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const [products, query] = await Promise.all([loadProducts(), searchParams]);
  const state = parseCatalogQuery(query, products);
  return <main><PageIntro eyebrow="Lark Care · product catalogue" title="Explore the" italic="catalogue." description="Search and filter every Lark Care product. Items with a listed price can be bought online; everything else is supplied against a quotation." /><div className="page-shell listing-page"><ProductGrid initialProducts={products} initialQuery={state.query} initialCategories={state.categories} initialSubcategory={state.subcategory} initialSort={state.sort} initialAvailability={state.availability} initialPage={state.page} /></div></main>;
}
