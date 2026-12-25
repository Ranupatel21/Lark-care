import { Router } from "express";
import bcrypt from "bcryptjs";
import { Customer } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import { loginInput, registerInput } from "../lib/schemas.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import type { Env } from "../config/env.js";

const publicCustomer = (c: { _id: unknown; email: string; name: string; phone?: string | null; company?: string | null; role?: string | null }) => ({ id: String(c._id), email: c.email, name: c.name, phone: c.phone ?? null, company: c.company ?? null, role: c.role === "admin" ? "admin" : "customer" });

export function authRouter(env: Env) {
  const r = Router();
  r.post("/register", async (req, res) => {
    const body = registerInput.parse(req.body);
    if (await Customer.exists({ email: body.email })) throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists");
    const { password, ...profile } = body;
    const c = await Customer.create({ ...profile, passwordHash: await bcrypt.hash(password, 12) });
    res.status(201).json({ token: signToken(String(c._id), env.JWT_SECRET, env.JWT_EXPIRES_IN), customer: publicCustomer(c) });
  });
  r.post("/login", async (req, res) => {
    const { email, password } = loginInput.parse(req.body);
    const c = await Customer.findOne({ email });
    // Same error for unknown email and wrong password: no account enumeration.
    if (!c || !(await bcrypt.compare(password, c.passwordHash)) || c.role === "admin") throw new AppError(401, "BAD_CREDENTIALS", "Incorrect email or password");
    res.json({ token: signToken(String(c._id), env.JWT_SECRET, env.JWT_EXPIRES_IN), customer: publicCustomer(c) });
  });
  r.get("/me", requireAuth(env.JWT_SECRET), async (req, res) => {
    const c = await Customer.findById(req.customerId);
    if (!c) throw new AppError(401, "UNAUTHENTICATED", "Please sign in");
    res.json({ customer: publicCustomer(c) });
  });
  return r;
}
