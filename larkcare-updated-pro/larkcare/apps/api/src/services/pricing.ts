import { Product } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import type { Env } from "../config/env.js";

export type CartInput = { slug: string; quantity: number }[];
export type PricedLine = { productSlug: string; name: string; unit: string; quantity: number; unitPricePaise: number; lineTotalPaise: number; moq: number };
export type Pricing = {
  lines: PricedLine[];
  subtotalPaise: number;
  shippingPaise: number;
  shippingConfigured: boolean;
  taxPaise: number;
  taxConfigured: boolean;
  totalPaise: number;
  currency: "INR";
};

const toPaise = (inr: number) => Math.round(inr * 100);

/**
 * Re-prices a cart from trusted catalogue data. Prices sent by the browser are never read.
 * Quote-only products, unknown products and quantities below MOQ are rejected.
 */
export async function priceCart(input: CartInput, env: Env): Promise<Pricing> {
  if (!input.length) throw new AppError(400, "EMPTY_CART", "Your cart is empty");
  const merged = new Map<string, number>();
  for (const { slug, quantity } of input) merged.set(slug, (merged.get(slug) ?? 0) + quantity);

  const products = await Product.find({ slug: { $in: [...merged.keys()] }, active: true }).lean();
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const issues: { slug: string; code: string; message: string }[] = [];
  const lines: PricedLine[] = [];

  for (const [slug, quantity] of merged) {
    const p = bySlug.get(slug);
    if (!p) { issues.push({ slug, code: "UNKNOWN_PRODUCT", message: "Product not found" }); continue; }
    if (p.quoteOnly || p.price === null || p.price === undefined) { issues.push({ slug, code: "QUOTE_ONLY", message: `${p.name} is available by quotation only` }); continue; }
    const moq = p.moq ?? 1;
    if (!Number.isInteger(quantity) || quantity < moq) { issues.push({ slug, code: "BELOW_MOQ", message: `${p.name}: minimum order is ${moq}` }); continue; }
    if (quantity > env.MAX_LINE_QUANTITY) { issues.push({ slug, code: "QUANTITY_TOO_HIGH", message: `${p.name}: please request a quote for this quantity` }); continue; }
    const unitPricePaise = toPaise(p.price);
    lines.push({ productSlug: p.slug, name: p.name, unit: p.unit ?? "Piece", quantity, unitPricePaise, lineTotalPaise: unitPricePaise * quantity, moq });
  }
  if (issues.length) throw new AppError(422, "CART_INVALID", "Some items cannot be purchased online", issues);

  const subtotalPaise = lines.reduce((n, l) => n + l.lineTotalPaise, 0);
  const shippingConfigured = env.SHIPPING_FLAT_INR !== undefined;
  const freeAt = env.FREE_SHIPPING_THRESHOLD_INR;
  const shippingPaise = shippingConfigured && !(freeAt !== undefined && subtotalPaise >= toPaise(freeAt)) ? toPaise(env.SHIPPING_FLAT_INR ?? 0) : 0;
  const taxConfigured = env.TAX_RATE_PERCENT !== undefined && env.TAX_RATE_PERCENT > 0;
  const taxPaise = taxConfigured ? Math.round(((subtotalPaise + shippingPaise) * (env.TAX_RATE_PERCENT ?? 0)) / 100) : 0;
  return { lines, subtotalPaise, shippingPaise, shippingConfigured, taxPaise, taxConfigured, totalPaise: subtotalPaise + shippingPaise + taxPaise, currency: "INR" };
}
