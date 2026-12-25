import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { categories, categoryDescription, getCategory, parseCatalogQuery } from "@/lib/catalog";
import { loadProducts } from "@/lib/live-catalog";
import { PageIntro } from "@/components/storefront/page-intro";
import { ProductGrid } from "@/components/storefront/product-grid";

export function generateStaticParams() { return categories.map(({ slug }) => ({ slug })); }
export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params; const category = getCategory(slug);
  if (!category) return { title: "Category not found" };
  return { title: category.name, description: categoryDescription(category, (await loadProducts()).filter((item) => item.category === slug).length), alternates: { canonical: `/categories/${slug}` } };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  const { slug } = await params; const category = getCategory(slug); if (!category) notFound();
  const query = await searchParams;
  const subcategory = Array.isArray(query.subcategory) ? query.subcategory[0] : query.subcategory;
  if (slug === "surgical-disposable-products" && subcategory === "Rapid Test Kits – Urine") {
    const destination = new URLSearchParams({ subcategory: "Urine Diagnostic Products" });
    for (const [key, value] of Object.entries(query)) {
      if (key === "subcategory" || key === "category" || value === undefined) continue;
      for (const entry of Array.isArray(value) ? value : [value]) destination.append(key, entry);
    }
    redirect(`/categories/diagnostic-products?${destination}`);
  }
  const products = await loadProducts();
  const items = products.filter((item) => item.category === category.slug);
  const state = parseCatalogQuery(query, items);
  const buyable = items.filter((p) => p.purchasable).length;
  return <main>
    <PageIntro eyebrow="The Lark Care catalogue" title={category.name} description={categoryDescription(category, items.length)} breadcrumb={category.name} />
    <nav className="page-shell category-browser" aria-label="Browse catalogue categories"><span className="eyebrow">Categories</span><div>{categories.map((item) => <Link key={item.slug} href={`/categories/${item.slug}`} aria-current={item.slug === category.slug ? "page" : undefined} className={item.slug === category.slug ? "is-current" : ""}><span>{item.name}</span><small>{products.filter((product) => product.category === item.slug).length}</small></Link>)}</div></nav>
    {!!category.subcategories.length && <nav className="page-shell category-browser" aria-label="Subcategories"><span className="eyebrow">Subcategories</span><div>{category.subcategories.map((sub) => <Link key={sub.slug} href={`/categories/${category.slug}?subcategory=${encodeURIComponent(sub.name)}`} className={state.subcategory === sub.name ? "is-current" : ""}><span>{sub.name}</span><small>{items.filter((p) => p.subcategory === sub.name).length}</small></Link>)}</div></nav>}
    <div className="page-shell listing-page category-listing"><div className="category-listing-head"><div><span className="eyebrow">{buyable} of {items.length} available to buy online</span><h2>{category.name}</h2></div><Link href="/wholesale" className="text-link">Request a quote for this category <ArrowRight size={15} /></Link></div>
      <ProductGrid key={JSON.stringify([category.slug, state])} initialProducts={items} initialQuery={state.query} initialCategories={state.categories} initialSubcategory={state.subcategory} initialSort={state.sort} initialAvailability={state.availability} initialPage={state.page} showCategoryFilter={false} /></div></main>;
}
