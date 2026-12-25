import { Router } from "express";
import { z } from "zod";
import { cartItems } from "../lib/schemas.js";
import { AppError } from "../lib/errors.js";
import { Customer, Product } from "../models/index.js";
import { requireAuth } from "../middleware/auth.js";
import { priceCart } from "../services/pricing.js";
import type { Env } from "../config/env.js";

const savedCart = z.object({ items: cartItems.min(0), revision: z.number().int().nonnegative() });

export function cartRouter(env: Env) {
  const r = Router();
  r.post("/validate", async (req, res) => {
    const { items } = z.object({ items: cartItems }).parse(req.body);
    res.json({ pricing: await priceCart(items, env) });
  });
  r.use(requireAuth(env.JWT_SECRET));
  r.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  r.get("/", async (req, res) => {
    const customer = await Customer.findById(req.customerId).select("cartItems cartRevision").lean();
    if (!customer) throw new AppError(401, "UNAUTHENTICATED", "Please sign in");
    const items = customer.cartItems ?? [];
    const available = items.length ? await Product.find({ slug: { $in: items.map((item) => item.slug) }, active: true, quoteOnly: false, price: { $type: "number" } }).select("slug moq").lean() : [];
    const minimums = new Map(available.map(({ slug, moq }) => [slug, moq ?? 1]));
    res.json({
      items: items.flatMap((item) => {
        const minimum = minimums.get(item.slug ?? "");
        return minimum !== undefined ? [{ slug: item.slug, quantity: Math.min(env.MAX_LINE_QUANTITY, Math.max(minimum, item.quantity ?? minimum)) }] : [];
      }),
      revision: customer.cartRevision ?? 0,
    });
  });
  r.put("/", async (req, res) => {
    const { items, revision } = savedCart.parse(req.body);
    const pricing = items.length ? await priceCart(items, env) : null;
    const cartItems = pricing?.lines.map(({ productSlug, quantity }) => ({ slug: productSlug, quantity })) ?? [];
    const updated = await Customer.findOneAndUpdate(
      { _id: req.customerId, $or: [{ cartRevision: revision }, ...(revision === 0 ? [{ cartRevision: { $exists: false } }] : [])] },
      { $set: { cartItems }, $inc: { cartRevision: 1 } },
      { new: true, projection: { cartItems: 1, cartRevision: 1 } },
    ).lean();
    if (!updated) throw new AppError(409, "CART_CHANGED", "Your cart changed on another device. Please try again.");
    res.json({ items: updated.cartItems, revision: updated.cartRevision });
  });
  return r;
}
