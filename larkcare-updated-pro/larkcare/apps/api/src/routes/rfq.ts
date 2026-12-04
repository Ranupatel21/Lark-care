import { Router } from "express";
import { Product, Rfq } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import { randomRef } from "../lib/crypto.js";
import { rfqInput } from "../lib/schemas.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import type { Env } from "../config/env.js";

export function rfqRouter(env: Env) {
  const r = Router();
  r.post("/", optionalAuth(env.JWT_SECRET), async (req, res) => {
    const body = rfqInput.parse(req.body);
    const products = await Product.find({ slug: { $in: body.items.map((i) => i.slug) }, active: true }).select("slug name").lean();
    const names = new Map(products.map((p) => [p.slug, p.name]));
    const unknown = body.items.filter((i) => !names.has(i.slug)).map((i) => i.slug);
    if (unknown.length) throw new AppError(422, "UNKNOWN_PRODUCT", "Some products no longer exist", unknown);
    const rfq = await Rfq.create({
      reference: `RFQ-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomRef()}`, type: body.type, customer: req.customerId, contact: body.contact,
      items: body.items.map((i) => ({ productSlug: i.slug, name: names.get(i.slug), quantity: i.quantity })), message: body.message,
    });
    res.status(201).json({ reference: rfq.reference, status: rfq.status });
  });
  r.get("/", requireAuth(env.JWT_SECRET), async (req, res) => {
    res.json({ requests: await Rfq.find({ customer: req.customerId }).sort({ createdAt: -1 }).limit(50).select("-__v").lean() });
  });

  return r;
}
