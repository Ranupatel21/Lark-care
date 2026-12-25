/**
 * The bundled catalogue and photo map provide the initial listings.
 * The storefront merges admin-managed product changes from the API.
 */
import rawCatalog from "@/data/catalog.json";
import rawImages from "@/data/product-images.json";
import { API_URL } from "@/lib/api";

export type ProductSpecification = { label: string; value: string };
export type ProductImage = { src: string; alt: string };
export type Subcategory = { slug: string; name: string };
export type CatalogueBrand = Subcategory & { aliases?: string[] };

export type Category = {
  id: string; slug: string; name: string; shortName: string; description: string | null; sourceUrl: string | null; subcategories: Subcategory[];
  brands?: CatalogueBrand[];
};

export type Product = {
  id: string; slug: string; name: string; category: string; subcategory: string | null; description: string | null;
  images: ProductImage[]; specifications: ProductSpecification[]; moq: number | null; unit: string | null;
  price: number | null; currency: "INR" | null; quoteOnly: boolean; purchasable: boolean; sourceUrl: string | null; imageSources: string[];
};

type CatalogFile = {
  categories: Omit<Category, "id">[];
  products: { slug: string; name: string; category: string; subcategory: string | null; description: string | null; specifications: ProductSpecification[]; moq: number | null; unit: string | null; price: number | null; currency: "INR" | null; quoteOnly: boolean; sourceUrl: string | null; imageSources: string[] }[];
};
const catalog = rawCatalog as unknown as CatalogFile;
const imageMap = rawImages as unknown as Record<string, { src: string; alt?: string }[]>;

export const categories: Category[] = catalog.categories.map((c) => ({ ...c, id: c.slug }));

export const products: Product[] = catalog.products.map((p) => ({
  ...p,
  id: p.slug,
  images: (imageMap[p.slug] ?? []).map((img, i) => ({ src: img.src, alt: img.alt ?? `${p.name}${i ? ` – view ${i + 1}` : ""}` })),
  purchasable: !p.quoteOnly && p.price !== null,
}));

export const productsMissingImages = products.filter((product) => product.images.length === 0);

export const getCategory = (slug: string) => categories.find((category) => category.slug === slug);
export const getProduct = (slug: string) => products.find((product) => product.slug === slug);
export type ProductChange = Omit<Product, "id" | "images" | "purchasable"> & { active: boolean; storefrontImages?: ProductImage[] };
export const productImageUrl = (src: string) => src.startsWith("/api/product-images/") ? `${API_URL}${src}` : src;
export function applyProductChanges(changes: ProductChange[]) {
  if (!changes.length) return products;
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  for (const change of changes) {
    const { active, storefrontImages, ...fields } = change;
    if (!active) {
      bySlug.delete(fields.slug);
      continue;
    }
    const images = storefrontImages
      ? storefrontImages.map(({ src, alt }) => ({ src: productImageUrl(src), alt: alt || fields.name }))
      : bySlug.get(fields.slug)?.images ?? [];
    bySlug.set(fields.slug, { ...fields, id: fields.slug, images, purchasable: !fields.quoteOnly && fields.price !== null });
  }
  return [...bySlug.values()];
}
export const getCategoryForProduct = (product: Product) => getCategory(product.category);
export function getProductBrand(product: Product, category = getCategoryForProduct(product)) {
  const name = product.specifications.find(({ label }) => label.trim().toLowerCase() === "brand")?.value.trim().toLowerCase();
  return category?.brands?.find((brand) => [brand.name, ...(brand.aliases ?? [])].some((value) => value.toLowerCase() === name));
}

export function categoryHref(slug: string, brand?: string, subcategory?: string) {
  const params = new URLSearchParams();
  if (brand) params.set("brand", brand);
  if (subcategory) params.set("subcategory", subcategory);
  const query = params.toString();
  return `/categories/${slug}${query ? `?${query}` : ""}`;
}
export const productsInCategory = (slug: string) => products.filter((product) => product.category === slug);
export const categoryCount = (slug: string) => productsInCategory(slug).length;

/** Short description built only from real data: the written description if any, else the first published specifications. */
export function productSummary(product: Product): string | null {
  if (product.description) return product.description;
  const specs = product.specifications.slice(0, 2).map((s) => `${s.label}: ${s.value}`);
  return specs.length ? specs.join(" · ") : null;
}

export function relatedProducts(product: Product, limit = 4, listing = products): Product[] {
  const same = listing.filter((p) => p.slug !== product.slug && p.category === product.category && (!product.subcategory || p.subcategory === product.subcategory));
  return same.sort((a, b) => Number(b.purchasable) - Number(a.purchasable)).slice(0, limit);
}

export function categoryDescription(category: Category, n = categoryCount(category.slug)): string {
  if (category.description) return category.description;
  return `${n} ${n === 1 ? "product" : "products"} listed under ${category.name} in the Lark Care catalogue.`;
}

/** Browse tiles/menus: a category's subcategories when it has them, otherwise the category itself. */
export type BrowseEntry = { key: string; name: string; href: string; count: number; categorySlug: string };
export const browseEntries: BrowseEntry[] = categories.flatMap((c) => c.subcategories.length
  ? c.subcategories.map((s) => ({ key: `${c.slug}:${s.slug}`, name: s.name, href: `/categories/${c.slug}?subcategory=${encodeURIComponent(s.name)}`, count: products.filter((p) => p.category === c.slug && p.subcategory === s.name).length, categorySlug: c.slug }))
  : [{ key: c.slug, name: c.name, href: `/categories/${c.slug}`, count: categoryCount(c.slug), categorySlug: c.slug }]);

export const catalogueStats = {
  categories: categories.length,
  products: products.length,
  priced: products.filter((p) => p.purchasable).length,
  withImages: products.filter((p) => p.images.length > 0).length,
};

export type CatalogQuery = Record<string, string | string[] | undefined>;
export const SORTS = ["relevance", "name", "price-asc", "price-desc", "moq"] as const;
export type SortKey = (typeof SORTS)[number];

export function parseCatalogQuery(query: CatalogQuery, listingProducts: Product[] = products, configuredSubcategories: Subcategory[] = []) {
  const first = (key: string) => { const value = query[key]; return Array.isArray(value) ? value[0] ?? "" : value ?? ""; };
  const allowedCategories = new Set(categories.map((category) => category.slug));
  const allowedSubcategories = new Set(listingProducts.flatMap((product) => (product.subcategory ? [product.subcategory] : [])));
  for (const { name } of configuredSubcategories) allowedSubcategories.add(name);
  const rawSort = first("sort") === "price" ? "price-asc" : first("sort");
  const page = Number.parseInt(first("page"), 10);
  return {
    query: first("q"),
    categories: [...new Set(first("category").split(",").filter((slug) => allowedCategories.has(slug)))],
    subcategory: allowedSubcategories.has(first("subcategory")) ? first("subcategory") : "",
    sort: (SORTS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : ("relevance" as SortKey),
    availability: first("availability") === "buy" ? ("buy" as const) : ("all" as const),
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}
