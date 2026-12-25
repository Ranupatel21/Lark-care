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
export type CategoryBrandGroup = CatalogueBrand & { count: number; subcategories: Subcategory[] };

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
const normalizedName = (name: string) => name.trim().toLowerCase();
const catalogueCompanies = new Set(["astam diagnostics", "astam", "manish medi innovation", "lark hospicare", "uromed tech", "uromed"]);

function storefrontSpecifications(specifications: ProductSpecification[]) {
  return specifications.flatMap(specification => {
    const value = normalizedName(specification.value);
    if (catalogueCompanies.has(value)) return [];
    if (normalizedName(specification.label) === "brand" && value === "pratham (astam diagnostics)") {
      return [{ ...specification, value: "Pratham" }];
    }
    return [specification];
  });
}

function storefrontImageAlt(alt: string | undefined, fallback: string) {
  const text = alt?.trim() ?? "";
  const normalized = normalizedName(text);
  for (const company of catalogueCompanies) {
    if (normalized === company || normalized.startsWith(`${company} `)) {
      return text.slice(company.length).trim() || fallback;
    }
  }
  return text || fallback;
}

export const categories: Category[] = catalog.categories.map((c) => ({ ...c, id: c.slug }));

export const products: Product[] = catalog.products.map((p) => ({
  ...p,
  specifications: storefrontSpecifications(p.specifications),
  id: p.slug,
  images: (imageMap[p.slug] ?? []).map((img, i) => ({ src: img.src, alt: storefrontImageAlt(img.alt, `${p.name}${i ? ` – view ${i + 1}` : ""}`) })),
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
      ? storefrontImages.map(({ src, alt }) => ({ src: productImageUrl(src), alt: storefrontImageAlt(alt, fields.name) }))
      : bySlug.get(fields.slug)?.images ?? [];
    bySlug.set(fields.slug, { ...fields, specifications: storefrontSpecifications(fields.specifications), id: fields.slug, images, purchasable: !fields.quoteOnly && fields.price !== null });
  }
  return [...bySlug.values()];
}
export const getCategoryForProduct = (product: Product) => getCategory(product.category);

const syringeBrands: CatalogueBrand[] = [
  { slug: "hucl", name: "HUCL", aliases: ["Hindustan Ultra Care Limited (HUCL)"] },
  { slug: "nubeno", name: "Nubeno", aliases: ["Nubeno Healthcare"] },
];

const catalogueSlug = (name: string) => normalizedName(name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
export const brandHasName = (brand: CatalogueBrand, name: string) =>
  [brand.name, ...(brand.aliases ?? [])].some(label => normalizedName(label) === normalizedName(name));

export function getProductBrand(product: Product, category = getCategoryForProduct(product)): CatalogueBrand | undefined {
  const name = product.specifications.find(entry => normalizedName(entry.label) === "brand")?.value.trim();
  if (!name || catalogueCompanies.has(normalizedName(name))) return;
  const known = category?.brands?.find(brand => brandHasName(brand, name))
    ?? (product.category === "surgical-disposable-syringes" ? syringeBrands.find(brand => brandHasName(brand, name)) : undefined);
  const slug = catalogueSlug(name);
  return known ?? (slug ? { slug, name } : undefined);
}

export function getCategoryBrandGroups(category: Category, listing: Product[]): CategoryBrandGroup[] {
  const groups = new Map<string, { brand: CatalogueBrand; count: number; names: Set<string> }>();
  for (const product of listing) {
    if (product.category !== category.slug) continue;
    const brand = getProductBrand(product, category);
    if (!brand) continue;
    const group = groups.get(brand.slug) ?? { brand, count: 0, names: new Set<string>() };
    group.count++;
    if (product.subcategory && !brandHasName(brand, product.subcategory)) group.names.add(product.subcategory);
    groups.set(brand.slug, group);
  }
  const configuredOrder = new Map(category.brands?.map((brand, index) => [brand.slug, index]));
  return [...groups.values()].map(({ brand, count, names }) => ({
    ...brand,
    count,
    subcategories: [
      ...category.subcategories.filter(subcategory => names.delete(subcategory.name)),
      ...[...names].sort().map(name => ({ name, slug: catalogueSlug(name) })),
    ],
  })).sort((a, b) => (configuredOrder.get(a.slug) ?? configuredOrder.size) - (configuredOrder.get(b.slug) ?? configuredOrder.size) || a.name.localeCompare(b.name));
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
