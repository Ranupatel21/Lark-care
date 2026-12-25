import fs from "node:fs";
import path from "node:path";
import { Category, Product } from "../models/index.js";

type CatalogFile = {
  categories: { slug: string; name: string; shortName?: string; description: string | null; sourceUrl: string | null; subcategories: { slug: string; name: string }[]; brands?: { slug: string; name: string; aliases?: string[] }[] }[];
  products: { slug: string; name: string; category: string; subcategory: string | null; description: string | null; specifications: { label: string; value: string }[]; moq: number | null; unit: string | null; price: number | null; currency: string | null; quoteOnly: boolean; sourceUrl: string | null; imageSources: string[] }[];
};

/** Idempotent upsert keyed on slug. Never deletes, so re-running cannot lose products or orders. */
export async function seedCatalog(file: string) {
  const data = JSON.parse(fs.readFileSync(path.resolve(file), "utf8")) as CatalogFile;
  await Category.bulkWrite(data.categories.map((c) => ({ updateOne: { filter: { slug: c.slug }, update: { $set: c }, upsert: true } })) as unknown as Parameters<typeof Category.bulkWrite>[0]);
  await Product.bulkWrite(data.products.flatMap((p) => {
    const values = { ...p, currency: p.currency ?? "INR", quoteOnly: p.quoteOnly || p.price === null };
    return [
      { updateOne: { filter: { slug: p.slug }, update: { $setOnInsert: values }, upsert: true } },
      { updateOne: { filter: { slug: p.slug, adminManaged: { $ne: true } }, update: { $set: values } } },
    ];
  }) as unknown as Parameters<typeof Product.bulkWrite>[0]);
  return { categories: data.categories.length, products: data.products.length };
}
