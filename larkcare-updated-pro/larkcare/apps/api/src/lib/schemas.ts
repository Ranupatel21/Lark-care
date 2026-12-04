import { z } from "zod";

export const phone = z.string().trim().regex(/^\+?[0-9][0-9 -]{6,17}$/, "Enter a valid phone number");
export const cartItems = z.array(z.object({ slug: z.string().min(1).max(200), quantity: z.number().int().positive() })).min(1).max(100);

export const addressInput = z.object({
  label: z.string().max(40).optional(),
  fullName: z.string().trim().min(2).max(100),
  phone,
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional().default(""),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(3).max(12),
  country: z.string().trim().length(2).toUpperCase().default("IN"),
  isDefaultShipping: z.boolean().optional(),
  isDefaultBilling: z.boolean().optional(),
}).superRefine((a, ctx) => {
  if (a.country === "IN" && !/^[1-9][0-9]{5}$/.test(a.postalCode)) ctx.addIssue({ code: "custom", path: ["postalCode"], message: "Enter a valid 6-digit PIN code" });
});

export const contactInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  phone,
  company: z.string().trim().max(150).optional(),
  gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/, "Invalid GSTIN").optional().or(z.literal("").transform(() => undefined)),
});

export const checkoutInput = z.object({
  items: cartItems,
  contact: contactInput,
  shippingAddress: addressInput,
  billingAddress: addressInput.optional(),
});

export const registerInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100).regex(/[A-Za-z]/, "Include a letter").regex(/[0-9]/, "Include a number"),
  phone: phone.optional(),
  company: z.string().trim().max(150).optional(),
});
export const loginInput = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(100) });

export const verifyInput = z.object({
  razorpay_order_id: z.string().min(5).max(64),
  razorpay_payment_id: z.string().min(5).max(64),
  razorpay_signature: z.string().min(10).max(256),
});

export const rfqInput = z.object({
  type: z.enum(["rfq", "contact"]).default("rfq"),
  contact: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email(),
    phone: phone.optional().or(z.literal("").transform(() => undefined)),
    company: z.string().trim().max(150).optional(),
    country: z.string().trim().max(80).optional(),
  }),
  items: z.array(z.object({ slug: z.string().min(1).max(200), quantity: z.number().int().positive().max(10_000_000) })).max(100).default([]),
  message: z.string().trim().max(3000).optional().default(""),
}).superRefine((v, ctx) => {
  if (v.type === "rfq" && !v.items.length && !v.message) ctx.addIssue({ code: "custom", path: ["items"], message: "Add at least one product or describe your requirement" });
  if (v.type === "contact" && !v.message) ctx.addIssue({ code: "custom", path: ["message"], message: "Please add a message" });
});
