/**
 * Catalogue data layer. Source of truth is src/data/catalog.json (shared with the API seed).
 * Product photos come ONLY from src/data/product-images.json, which `npm run sync:catalog`
 * fills with locally stored files; nothing is hotlinked from the old website.
 */
import rawCatalog from "@/data/catalog.json";
import rawImages from "@/data/product-images.json";

export type ProductSpecification = { label: string; value: string };
export type ProductImage = { src: string; alt: string };
export type Subcategory = { slug: string; name: string };

export type Category = {
  id: string; slug: string; name: string; shortName: string; description: string | null; sourceUrl: string | null; subcategories: Subcategory[];
};

export type Product = {
  id: string; slug: string; name: string; category: string; subcategory: string | null; description: string | null;
  images: ProductImage[]; specifications: ProductSpecification[]; moq: number | null; unit: string | null;
  price: number | null; currency: "INR" | null; quoteOnly: boolean; purchasable: boolean; sourceUrl: string | null; imageSources: string[];
};

type CatalogFile = {
  categories: { slug: string; name: string; shortName: string; description: string | null; sourceUrl: string | null; subcategories: Subcategory[] }[];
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
export const getCategoryForProduct = (product: Product) => getCategory(product.category);
export const productsInCategory = (slug: string) => products.filter((product) => product.category === slug);
export const categoryCount = (slug: string) => productsInCategory(slug).length;

/** Short description built only from real data: the written description if any, else the first published specifications. */
export function productSummary(product: Product): string | null {
  if (product.description) return product.description;
  const specs = product.specifications.slice(0, 2).map((s) => `${s.label}: ${s.value}`);
  return specs.length ? specs.join(" · ") : null;
}

export function relatedProducts(product: Product, limit = 4): Product[] {
  const same = products.filter((p) => p.slug !== product.slug && (product.subcategory ? p.subcategory === product.subcategory : p.category === product.category));
  return same.sort((a, b) => Number(b.purchasable) - Number(a.purchasable)).slice(0, limit);
}

export function categoryDescription(category: Category): string {
  if (category.description) return category.description;
  const n = categoryCount(category.slug);
  return `${n} ${n === 1 ? "product" : "products"} listed under ${category.name} in the Lark Care catalogue.`;
}

export const catalogueStats = {
  categories: categories.length,
  products: products.length,
  priced: products.filter((p) => p.purchasable).length,
  withImages: products.filter((p) => p.images.length > 0).length,
};

export type CatalogQuery = Record<string, string | string[] | undefined>;
export const SORTS = ["relevance", "name", "price-asc", "price-desc", "moq"] as const;
export type SortKey = (typeof SORTS)[number];

export function parseCatalogQuery(query: CatalogQuery, listingProducts: Product[] = products) {
  const first = (key: string) => { const value = query[key]; return Array.isArray(value) ? value[0] ?? "" : value ?? ""; };
  const allowedCategories = new Set(categories.map((category) => category.slug));
  const allowedSubcategories = new Set(listingProducts.flatMap((product) => (product.subcategory ? [product.subcategory] : [])));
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
