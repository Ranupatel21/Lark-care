import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { categories, categoryDescription, categoryHref, getCategory, getProductBrand, parseCatalogQuery } from "@/lib/catalog";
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
  const categoryItems = products.filter((item) => item.category === category.slug);
  const brandSlug = Array.isArray(query.brand) ? query.brand[0] : query.brand;
  const brand = category.brands?.find((entry) => entry.slug === brandSlug);
  const items = brand ? categoryItems.filter((item) => getProductBrand(item, category)?.slug === brand.slug) : categoryItems;
  const state = parseCatalogQuery(query, items, category.brands ? category.subcategories : []);
  const buyable = items.filter((p) => p.purchasable).length;
  return <main>
    <PageIntro eyebrow="The Lark Care catalogue" title={category.name} description={categoryDescription(category, categoryItems.length)} breadcrumb={category.name} />
    <nav className="page-shell category-browser" aria-label="Browse catalogue categories"><span className="eyebrow">Categories</span><div>{categories.map((item) => <Link key={item.slug} href={`/categories/${item.slug}`} aria-current={item.slug === category.slug ? "page" : undefined} className={item.slug === category.slug ? "is-current" : ""}><span>{item.name}</span><small>{products.filter((product) => product.category === item.slug).length}</small></Link>)}</div></nav>
    {!!category.brands?.length && <nav className="page-shell category-browser" aria-label="Suture brands"><span className="eyebrow">Brands</span><div>
      <Link href={categoryHref(category.slug)} className={!brand ? "is-current" : ""} aria-current={!brand ? "page" : undefined}>All brands</Link>
      {category.brands.map((entry) => <Link key={entry.slug} href={categoryHref(category.slug, entry.slug)} className={brand?.slug === entry.slug ? "is-current" : ""} aria-current={brand?.slug === entry.slug ? "page" : undefined}>{entry.name}</Link>)}
    </div></nav>}
    {!!category.subcategories.length && (!category.brands?.length || brand || state.subcategory) && <nav className="page-shell category-browser" aria-label={category.brands ? "Suture materials" : "Subcategories"}>
      <span className="eyebrow">{category.brands ? "Materials" : "Subcategories"}</span><div>
        {brand && <Link href={categoryHref(category.slug, brand.slug)} className={!state.subcategory ? "is-current" : ""}>All materials</Link>}
        {category.subcategories.map((sub) => <Link key={sub.slug} href={categoryHref(category.slug, brand?.slug, sub.name)} className={state.subcategory === sub.name ? "is-current" : ""}><span>{sub.name}</span><small>{items.filter((p) => p.subcategory === sub.name).length}</small></Link>)}
      </div>
    </nav>}
    <div className="page-shell listing-page category-listing"><div className="category-listing-head"><div><span className="eyebrow">{buyable} of {items.length} available to buy online</span><h2>{brand ? `${brand.name} sutures` : category.name}</h2></div><Link href="/wholesale" className="text-link">Request a quote for this category <ArrowRight size={15} /></Link></div>
      {brand && !items.length ? <div className="empty-results"><h3>No products listed for {brand.name} yet.</h3><Link href="/wholesale" className="button-secondary">Request a quote <ArrowRight size={15} /></Link></div> :
        <ProductGrid key={JSON.stringify([category.slug, brand?.slug, state])} initialProducts={items} initialQuery={state.query} initialCategories={state.categories} initialSubcategory={state.subcategory} initialSort={state.sort} initialAvailability={state.availability} initialPage={state.page} showCategoryFilter={false} subcategoryLabel={category.brands ? "Material" : undefined} showSubcategoryFilter={!category.brands?.length || Boolean(brand || state.subcategory)} />}
    </div></main>;
}
