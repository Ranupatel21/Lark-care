import { Router } from "express";
import { z } from "zod";
import { cartItems } from "../lib/schemas.js";
import { priceCart } from "../services/pricing.js";
import type { Env } from "../config/env.js";

/** Public, read-only: re-prices a cart from catalogue data so the UI shows trusted totals. */
export function cartRouter(env: Env) {
  const r = Router();
  r.post("/validate", async (req, res) => {
    const { items } = z.object({ items: cartItems }).parse(req.body);
    res.json({ pricing: await priceCart(items, env) });
  });
  return r;
}
