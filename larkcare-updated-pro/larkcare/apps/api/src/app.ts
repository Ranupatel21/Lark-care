import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import type { Env } from "./config/env.js";
import { razorpayConfigured } from "./config/env.js";
import { errorHandler } from "./lib/errors.js";
import type { RazorpayGateway } from "./services/razorpay.js";
import { catalogRouter } from "./routes/catalog.js";
import { authRouter } from "./routes/auth.js";
import { addressRouter } from "./routes/addresses.js";
import { cartRouter } from "./routes/cart.js";
import { ordersRouter } from "./routes/orders.js";
import { paymentsRouter } from "./routes/payments.js";
import { webhookRouter } from "./routes/webhooks.js";
import { rfqRouter } from "./routes/rfq.js";
import { adminRouter } from "./routes/admin.js";

export type AppDeps = { env: Env; gateway: RazorpayGateway | null; onOrderPaid?: (orderNumber: string) => void | Promise<void> };

export function createApp({ env, gateway, onOrderPaid }: AppDeps) {
  const app = express();
  const fx = { onPaid: onOrderPaid ?? ((n: string) => { console.log(`[order] ${n} paid`); }) };
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  const allowedOrigins = env.CORS_ORIGINS.split(",").map((s) => s.trim());
  const adminOrigins = env.ADMIN_CORS_ORIGINS.split(",").map((s) => s.trim());
  app.use(cors<express.Request>((req, done) => {
    const admin = req.path === "/api/admin" || req.path.startsWith("/api/admin/");
    done(null, { origin: admin ? adminOrigins : allowedOrigins, credentials: admin });
  }));

  // Webhooks first: they need the raw body and are authenticated by signature, not by origin or rate limit.
  app.use("/api/webhooks", webhookRouter(env, gateway, fx));

  const isTest = env.NODE_ENV === "test";
  const limiter = (max: number) => rateLimit({ windowMs: 15 * 60 * 1000, limit: isTest ? 10_000 : max, standardHeaders: true, legacyHeaders: false });
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", db: mongoose.connection.readyState === 1 ? "up" : "down", razorpayConfigured: razorpayConfigured(env), webhookSecretConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET) });
  });
  app.use("/api", catalogRouter());
  app.use("/api/auth", limiter(30), authRouter(env));
  app.use("/api/addresses", addressRouter(env));
  app.use("/api/cart", limiter(300), cartRouter(env));
  app.use("/api/orders", ordersRouter(env));
  app.use("/api/payments", limiter(100), paymentsRouter(env, gateway, fx));
  app.use("/api/rfq", limiter(30), rfqRouter(env));
  app.use("/api/admin", adminRouter(env));

  app.use((_req, res) => { res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } }); });
  app.use(errorHandler);
  return app;
}
