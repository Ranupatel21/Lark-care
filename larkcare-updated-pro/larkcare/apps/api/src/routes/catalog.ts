import { Router } from "express";
import { z } from "zod";
import { Category, Product, ProductImageAsset } from "../models/index.js";
import { AppError } from "../lib/errors.js";

const publicProduct = (p: Record<string, unknown>) => ({ ...p, purchasable: !p.quoteOnly && p.price !== null && p.price !== undefined });

export function catalogRouter() {
  const r = Router();
  r.get("/storefront/overrides", async (_req, res) => {
    const products = await Product.find({ adminManaged: true }).select("-_id -__v -adminManaged").lean();
    res.json({ products });
  });

  r.get("/product-images/:id", async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError(404, "NOT_FOUND", "Image not found");
    const image = await ProductImageAsset.findById(req.params.id);
    if (!image) throw new AppError(404, "NOT_FOUND", "Image not found");
    res.set({ "Content-Type": image.contentType, "Cache-Control": "public, max-age=31536000, immutable", "Cross-Origin-Resource-Policy": "cross-origin" });
    res.send(image.data);
  });

  r.get("/categories", async (_req, res) => {
    const [cats, counts] = await Promise.all([
      Category.find().select("-_id -__v").lean(),
      Product.aggregate([{ $match: { active: true } }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
    ]);
    const map = new Map(counts.map((c) => [c._id as string, c.count as number]));
    res.json({ categories: cats.map((c) => ({ ...c, productCount: map.get(c.slug) ?? 0 })) });
  });

  r.get("/categories/:slug", async (req, res) => {
    const cat = await Category.findOne({ slug: req.params.slug }).select("-_id -__v").lean();
    if (!cat) throw new AppError(404, "NOT_FOUND", "Category not found");
    res.json({ category: { ...cat, productCount: await Product.countDocuments({ category: cat.slug, active: true }) } });
  });

  const listQuery = z.object({
    category: z.string().optional(), subcategory: z.string().optional(), brand: z.string().max(100).optional(), q: z.string().max(100).optional(),
    purchasable: z.enum(["true", "false"]).optional(),
    page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(24),
  });
  r.get("/products", async (req, res) => {
    const q = listQuery.parse(req.query);
    const filter: Record<string, unknown> = { active: true };
    if (q.category) filter.category = q.category;
    if (q.subcategory) filter.subcategory = q.subcategory;
    if (q.brand) {
      const category = q.category ? await Category.findOne({ slug: q.category }).select("brands").lean() : null;
      const brand = category?.brands?.find(({ slug }) => slug === q.brand);
      if (!brand?.name) throw new AppError(400, "INVALID_BRAND", "Choose a brand from the selected category.");
      const escape = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.specifications = { $elemMatch: { label: /^\s*Brand\s*$/i, value: { $in: [brand.name, ...(brand.aliases ?? [])].map((name) => new RegExp(`^\\s*${escape(name)}\\s*$`, "i")) } } };
    }
    if (q.purchasable) filter.quoteOnly = q.purchasable === "false";
    if (q.q) filter.name = { $regex: q.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const [items, total] = await Promise.all([
      Product.find(filter).select("-_id -__v -imageSources").sort({ name: 1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
      Product.countDocuments(filter),
    ]);
    res.json({ products: items.map(publicProduct), total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) });
  });

  r.get("/products/:slug", async (req, res) => {
    const p = await Product.findOne({ slug: req.params.slug, active: true }).select("-_id -__v -imageSources").lean();
    if (!p) throw new AppError(404, "NOT_FOUND", "Product not found");
    res.json({ product: publicProduct(p as unknown as Record<string, unknown>) });
  });
  return r;
}
