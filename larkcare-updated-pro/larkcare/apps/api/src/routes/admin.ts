import express, { Router } from "express";
import { z } from "zod";
import { Category, Customer, Order, Product, ProductImageAsset, Rfq } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import { adminSessionRouter, requireAdminSession } from "../middleware/admin-session.js";
import type { Env } from "../config/env.js";

const slug = z.string().min(1).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const imagePath = z.string().max(400).refine((src) =>
  /^\/api\/product-images\/[a-f\d]{24}$/.test(src) || /^\/products\/(?!.*(?:\.\.|\/\/))[a-z\d/_% .()-]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(src),
  "Use an uploaded photo or a local product image");
const product = z.object({
  name: z.string().trim().min(2).max(200),
  category: slug,
  subcategory: z.string().trim().max(200).nullable(),
  description: z.string().trim().max(10000).nullable(),
  sourceUrl: z.string().trim().max(800).url().refine((url) => /^https?:\/\//i.test(url), "Use an HTTP or HTTPS product link").nullable().optional(),
  price: z.number().min(.01).max(10_000_000).refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < .000001, "Use at most two decimal places").nullable(),
  moq: z.number().int().min(1).max(100_000).nullable(),
  unit: z.string().trim().max(80).nullable(),
  quoteOnly: z.boolean(),
  active: z.boolean(),
  specifications: z.array(z.object({ label: z.string().trim().min(1).max(150), value: z.string().trim().min(1).max(2000) })).max(80),
  storefrontImages: z.array(z.object({ src: imagePath, alt: z.string().trim().max(240) })).max(12).optional(),
}).refine((p) => p.quoteOnly || p.price !== null, { path: ["price"], message: "Enter a price for products that can be bought online" });

const pageInput = z.object({ page: z.coerce.number().int().min(1).max(100_000).default(1), q: z.string().trim().max(100).default("") });
const pageSize = 24;
const regex = (q: string) => new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
const pageInfo = (page: number, total: number) => ({ page, total, pages: Math.max(1, Math.ceil(total / pageSize)) });
const fulfillment = z.enum(["unfulfilled", "processing", "shipped", "delivered"]);
const enquiryStatus = z.enum(["new", "in_review", "quoted", "closed"]);

async function productFields(body: unknown) {
  const fields = product.parse(body);
  const category = await Category.findOne({ slug: fields.category }).lean();
  if (!category) throw new AppError(422, "INVALID_CATEGORY", "Select an existing category.");
  if (fields.subcategory && !category.subcategories.some(({ name }) => name === fields.subcategory)) {
    throw new AppError(422, "INVALID_SUBCATEGORY", "Select a subcategory from this category.");
  }
  const ids = [...new Set(fields.storefrontImages?.filter(({ src }) => src.startsWith("/api/")).map(({ src }) => src.split("/").pop()) ?? [])];
  if (ids.length && await ProductImageAsset.countDocuments({ _id: { $in: ids } }) !== ids.length) {
    throw new AppError(422, "INVALID_IMAGES", "Upload the missing product photos again.");
  }
  return { ...fields, currency: "INR", adminManaged: true };
}

const imageSignatures: Record<string, (data: Buffer) => boolean> = {
  "image/jpeg": (data) => data.subarray(0, 3).equals(Buffer.from([255, 216, 255])),
  "image/png": (data) => data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/webp": (data) => data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP",
};

export function adminRouter(env: Env) {
  const r = Router();
  r.use(adminSessionRouter(env), requireAdminSession);

  r.get("/overview", async (_req, res) => {
    const [products, activeProducts, orders, paidOrders, customers, openEnquiries] = await Promise.all([
      Product.countDocuments(), Product.countDocuments({ active: true }), Order.countDocuments(),
      Order.countDocuments({ paymentStatus: "paid" }), Customer.countDocuments({ role: { $ne: "admin" } }),
      Rfq.countDocuments({ status: { $in: ["new", "in_review"] } }),
    ]);
    res.json({ products, activeProducts, orders, paidOrders, customers, openEnquiries });
  });

  r.get("/products", async (req, res) => {
    const { q, page } = pageInput.parse(req.query);
    const filters = z.object({ category: slug.optional(), visibility: z.enum(["active", "hidden"]).optional() }).parse(req.query);
    const filter = {
      ...(q ? { $or: [{ name: regex(q) }, { slug: regex(q) }] } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.visibility ? { active: filters.visibility === "active" } : {}),
    };
    const [items, total] = await Promise.all([
      Product.find(filter).select("-_id -__v").sort({ name: 1, slug: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Product.countDocuments(filter),
    ]);
    res.json({ items, ...pageInfo(page, total) });
  });

  r.post("/products", async (req, res) => {
    const id = z.object({ slug }).parse(req.body).slug;
    if (await Product.exists({ slug: id })) throw new AppError(409, "PRODUCT_EXISTS", "A product already uses this URL slug.");
    const item = await Product.create({ ...(await productFields(req.body)), slug: id });
    res.status(201).json({ item });
  });

  r.put("/products/:slug", async (req, res) => {
    const id = slug.parse(req.params.slug);
    const fields = await productFields(req.body);
    const revision = z.object({ revision: z.number().int().nonnegative() }).parse(req.body).revision;
    const item = await Product.findOneAndUpdate(
      { slug: id, $or: [{ revision }, ...(revision === 0 ? [{ revision: { $exists: false } }] : [])] },
      { $set: fields, $inc: { revision: 1 } }, { new: true },
    ).lean();
    if (!item) throw new AppError(409, "PRODUCT_CHANGED", "This product has changed. Reload the list and try again.");
    res.json({ item });
  });

  r.post("/images", express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" }), async (req, res) => {
    const type = req.headers["content-type"] ?? "";
    if (!Buffer.isBuffer(req.body) || !Object.hasOwn(imageSignatures, type) || !imageSignatures[type]?.(req.body)) {
      throw new AppError(415, "INVALID_IMAGE", "Upload a JPEG, PNG or WebP photo.");
    }
    const image = await ProductImageAsset.create({ contentType: type, data: req.body });
    res.status(201).json({ src: `/api/product-images/${String(image._id)}` });
  });

  r.get("/orders", async (req, res) => {
    const { q, page } = pageInput.parse(req.query);
    const status = z.enum(["pending_payment", "paid", "payment_failed", "cancelled"]).optional().parse(req.query.status);
    const filter = { ...(status ? { status } : {}), ...(q ? { $or: [{ orderNumber: regex(q) }, { "contact.email": regex(q) }, { "contact.name": regex(q) }] } : {}) };
    const [items, total] = await Promise.all([
      Order.find(filter).select("-accessTokenHash -__v -payment +adminNote").sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Order.countDocuments(filter),
    ]);
    res.json({ items, ...pageInfo(page, total) });
  });

  r.patch("/orders/:number", async (req, res) => {
    const update = z.object({ fulfillmentStatus: fulfillment, trackingNumber: z.string().trim().max(120), adminNote: z.string().trim().max(2000) }).parse(req.body);
    const order = await Order.findOneAndUpdate({
      orderNumber: req.params.number,
      ...(update.fulfillmentStatus !== "unfulfilled" ? { paymentStatus: "paid" } : {}),
    }, { $set: update }, { new: true }).select("-accessTokenHash -__v -payment +adminNote").lean();
    if (!order) throw new AppError(422, "ORDER_UNAVAILABLE", "Check the order number and payment status. Only paid orders can be fulfilled.");
    res.json({ item: order });
  });

  r.get("/customers", async (req, res) => {
    const { q, page } = pageInput.parse(req.query);
    const filter = { role: { $ne: "admin" }, ...(q ? { $or: [{ name: regex(q) }, { email: regex(q) }, { phone: regex(q) }, { company: regex(q) }] } : {}) };
    const [items, total] = await Promise.all([
      Customer.find(filter).select("name email phone company addresses createdAt").sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Customer.countDocuments(filter),
    ]);
    const counts = await Order.aggregate<{ _id: unknown; count: number }>([
      { $match: { customer: { $in: items.map(({ _id }) => _id) } } },
      { $group: { _id: "$customer", count: { $sum: 1 } } },
    ]);
    const byCustomer = new Map(counts.map(({ _id, count }) => [String(_id), count]));
    res.json({ items: items.map((item) => ({ ...item, orderCount: byCustomer.get(String(item._id)) ?? 0 })), ...pageInfo(page, total) });
  });

  r.get("/enquiries", async (req, res) => {
    const { q, page } = pageInput.parse(req.query);
    const status = enquiryStatus.optional().parse(req.query.status);
    const filter = { ...(status ? { status } : {}), ...(q ? { $or: [{ reference: regex(q) }, { "contact.name": regex(q) }, { "contact.email": regex(q) }] } : {}) };
    const [items, total] = await Promise.all([
      Rfq.find(filter).select("-__v").sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Rfq.countDocuments(filter),
    ]);
    res.json({ items, ...pageInfo(page, total) });
  });

  r.patch("/enquiries/:reference", async (req, res) => {
    const { status } = z.object({ status: enquiryStatus }).parse(req.body);
    const item = await Rfq.findOneAndUpdate({ reference: req.params.reference }, { $set: { status } }, { new: true }).select("-__v").lean();
    if (!item) throw new AppError(404, "NOT_FOUND", "Enquiry not found.");
    res.json({ item });
  });
  return r;
}
