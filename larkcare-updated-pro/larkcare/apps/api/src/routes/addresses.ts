import { Router } from "express";
import { Customer } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import { addressInput } from "../lib/schemas.js";
import { requireAuth } from "../middleware/auth.js";
import type { Env } from "../config/env.js";

export function addressRouter(env: Env) {
  const r = Router();
  r.use(requireAuth(env.JWT_SECRET));
  const load = async (id?: string) => {
    const c = await Customer.findById(id);
    if (!c) throw new AppError(401, "UNAUTHENTICATED", "Please sign in");
    return c;
  };
  const normaliseDefaults = (c: Awaited<ReturnType<typeof load>>, keepId: string) => {
    const kept = c.addresses.find((a) => String(a._id) === keepId);
    for (const a of c.addresses) {
      if (kept?.isDefaultShipping && a !== kept) a.isDefaultShipping = false;
      if (kept?.isDefaultBilling && a !== kept) a.isDefaultBilling = false;
    }
  };

  r.get("/", async (req, res) => { res.json({ addresses: (await load(req.customerId)).addresses }); });
  r.post("/", async (req, res) => {
    const c = await load(req.customerId);
    if (c.addresses.length >= 20) throw new AppError(422, "LIMIT", "Address limit reached");
    c.addresses.push(addressInput.parse(req.body));
    const added = c.addresses[c.addresses.length - 1];
    normaliseDefaults(c, String(added?._id));
    await c.save();
    res.status(201).json({ address: added });
  });
  r.put("/:id", async (req, res) => {
    const c = await load(req.customerId);
    const a = c.addresses.find((x) => String(x._id) === req.params.id);
    if (!a) throw new AppError(404, "NOT_FOUND", "Address not found");
    a.set(addressInput.parse(req.body));
    normaliseDefaults(c, String(a._id));
    await c.save();
    res.json({ address: a });
  });
  r.delete("/:id", async (req, res) => {
    const c = await load(req.customerId);
    const a = c.addresses.find((x) => String(x._id) === req.params.id);
    if (!a) throw new AppError(404, "NOT_FOUND", "Address not found");
    a.deleteOne();
    await c.save();
    res.status(204).end();
  });
  return r;
}
