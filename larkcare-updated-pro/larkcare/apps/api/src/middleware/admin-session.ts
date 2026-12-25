import bcrypt from "bcryptjs";
import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { AdminSession, Customer } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import { randomToken, sha256 } from "../lib/crypto.js";
import { loginInput } from "../lib/schemas.js";
import type { Env } from "../config/env.js";

const COOKIE = "lark_admin_session";
const LIFETIME = 8 * 60 * 60 * 1000;
const loopback = new Set(["127.0.0.1", "::ffff:127.0.0.1", "::1"]);
const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const dummyHash = bcrypt.hashSync(randomToken(), 12);

function sessionHash(cookie?: string) {
  const raw = cookie?.match(/(?:^|;\s*)lark_admin_session=([a-f0-9]{48})(?=;|$)/)?.[1];
  return raw ? sha256(raw) : undefined;
}

export function adminSessionRouter(env: Env) {
  const router = Router();
  const disabled = (env.ADMIN_ACCESS ?? (env.NODE_ENV === "production" ? "disabled" : "loopback")) === "disabled";
  const origins = env.ADMIN_CORS_ORIGINS.split(",").map((origin) => origin.trim());
  const cookie = { httpOnly: true, sameSite: "strict" as const, secure: env.NODE_ENV === "production", path: "/api/admin" };
  const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: env.NODE_ENV === "test" ? 1000 : 10, standardHeaders: true, legacyHeaders: false });

  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    const host = req.get("host") ?? "";
    const origin = req.get("origin");
    if (disabled || !loopback.has(req.socket.remoteAddress ?? "") || !localHost.test(host) ||
      req.get("forwarded") || req.get("x-forwarded-for") || req.get("x-real-ip") ||
      (origin && (!origins.includes(origin) || new URL(origin).hostname !== host.toLowerCase().match(localHost)?.[1]))) {
      throw new AppError(403, "ADMIN_LOCAL_ONLY", "Admin access is available only from the local admin browser.");
    }
    next();
  });

  router.post("/login", loginLimit, async (req, res) => {
    const { email, password } = loginInput.parse(req.body);
    const admin = await Customer.findOne({ email, role: "admin" }).select("passwordHash");
    const valid = await bcrypt.compare(password, admin?.passwordHash ?? dummyHash);
    if (!admin || !valid) throw new AppError(401, "BAD_ADMIN_CREDENTIALS", "Incorrect admin email or password.");
    const previous = sessionHash(req.get("cookie"));
    if (previous) await AdminSession.deleteOne({ tokenHash: previous });
    const token = randomToken();
    await AdminSession.create({ tokenHash: sha256(token), customer: admin._id, expiresAt: new Date(Date.now() + LIFETIME) });
    res.cookie(COOKIE, token, { ...cookie, maxAge: LIFETIME }).status(204).end();
  });

  router.post("/logout", async (req, res) => {
    const tokenHash = sessionHash(req.get("cookie"));
    if (tokenHash) await AdminSession.deleteOne({ tokenHash });
    res.clearCookie(COOKIE, cookie).status(204).end();
  });
  return router;
}

export const requireAdminSession: RequestHandler = async (req, _res, next) => {
  const tokenHash = sessionHash(req.get("cookie"));
  const session = tokenHash && await AdminSession.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
  if (!session || !await Customer.exists({ _id: session.customer, role: "admin" })) {
    throw new AppError(401, "ADMIN_SIGN_IN_REQUIRED", "Sign in to the admin panel.");
  }
  next();
};
