import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "../lib/errors.js";

declare module "express-serve-static-core" {
  interface Request { customerId?: string }
}

export const signToken = (customerId: string, secret: string, expiresIn: string) =>
  jwt.sign({ sub: customerId }, secret, { expiresIn: expiresIn as jwt.SignOptions["expiresIn"] });

function read(header: string | undefined, secret: string): string | null {
  if (!header?.startsWith("Bearer ")) return null;
  try {
    const payload = jwt.verify(header.slice(7), secret);
    return typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : null;
  } catch { return null; }
}

export const requireAuth = (secret: string): RequestHandler => (req, _res, next) => {
  const id = read(req.headers.authorization, secret);
  if (!id) throw new AppError(401, "UNAUTHENTICATED", "Please sign in");
  req.customerId = id;
  next();
};

export const optionalAuth = (secret: string): RequestHandler => (req, _res, next) => {
  const id = read(req.headers.authorization, secret);
  if (id) req.customerId = id;
  next();
};
