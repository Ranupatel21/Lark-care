import { z } from "zod";

const optionalNumber = z.preprocess((v) => (v === "" || v === undefined ? undefined : Number(v)), z.number().nonnegative().optional());
const bool = z.preprocess((v) => (typeof v === "string" ? ["1", "true", "yes"].includes(v.toLowerCase()) : v), z.boolean());

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://127.0.0.1:3000"),
  ADMIN_ACCESS: z.enum(["loopback", "disabled"]).optional(),
  ADMIN_CORS_ORIGINS: z.string().default("http://localhost:3001,http://127.0.0.1:3001"),
  // Razorpay (use TEST keys while developing: rzp_test_...). All optional so the API can boot without them.
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_AUTO_CAPTURE: bool.default(false),
  // Commercial rules. Leave blank to mean "not configured".
  SHIPPING_FLAT_INR: optionalNumber,
  FREE_SHIPPING_THRESHOLD_INR: optionalNumber,
  TAX_RATE_PERCENT: optionalNumber,
  MAX_LINE_QUANTITY: z.coerce.number().int().positive().default(100000),
  // International payments are intentionally NOT implemented; this only reports configuration state.
  INTERNATIONAL_PAYMENT_PROVIDER: z.enum(["none", "stripe", "paypal"]).default("none"),
  CATALOG_PATH: z.string().default("../storefront/src/data/catalog.json"),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(raw: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export const razorpayConfigured = (env: Env) => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
