import { Router, type Request } from "express";
import { Order, type OrderDoc } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import { safeEqualHex, sha256 } from "../lib/crypto.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import type { Env } from "../config/env.js";

export const serializeOrder = (o: OrderDoc & { toObject?: () => unknown }) => {
  const { accessTokenHash: _h, __v: _v, ...rest } = (o.toObject ? o.toObject() : o) as Record<string, unknown>;
  void _h; void _v;
  return rest;
};

/** An order may be read by its owner (JWT) or by whoever holds the one-time access token issued at checkout. */
export async function loadOrderForRequest(req: Request, orderNumber: string, token?: string) {
  const order = await Order.findOne({ orderNumber });
  const ownerOk = order?.customer && req.customerId && String(order.customer) === req.customerId;
  const tokenOk = order && token && safeEqualHex(sha256(token), order.accessTokenHash);
  // Same response for "missing" and "forbidden" so order numbers can't be probed.
  if (!order || !(ownerOk || tokenOk)) throw new AppError(404, "NOT_FOUND", "Order not found");
  return order;
}

export function ordersRouter(env: Env) {
  const r = Router();
  r.get("/", requireAuth(env.JWT_SECRET), async (req, res) => {
    const orders = await Order.find({ customer: req.customerId }).sort({ createdAt: -1 }).limit(50);
    res.json({ orders: orders.map(serializeOrder) });
  });
  r.get("/:orderNumber", optionalAuth(env.JWT_SECRET), async (req, res) => {
    const token = typeof req.query.token === "string" ? req.query.token : undefined;
    res.json({ order: serializeOrder(await loadOrderForRequest(req, String(req.params.orderNumber), token)) });
  });
  return r;
}
