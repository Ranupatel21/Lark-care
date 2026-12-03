import mongoose from "mongoose";
import request from "supertest";
import { loadEnv, type Env } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { seedCatalog } from "../src/services/seed.js";
import type { RazorpayGateway, RzpPayment } from "../src/services/razorpay.js";

export const KEY_SECRET = "test_key_secret_not_real";
export const WEBHOOK_SECRET = "test_webhook_secret_not_real";

export function testEnv(over: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: "test", MONGODB_URI: process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017/larkcare_test",
    JWT_SECRET: "x".repeat(40), RAZORPAY_KEY_ID: "rzp_test_dummy", RAZORPAY_KEY_SECRET: KEY_SECRET, RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    CATALOG_PATH: "../storefront/src/data/catalog.json", ...over,
  });
}

/** In-memory stand-in for Razorpay's API. Tests decide what "Razorpay says" about each payment. */
export class FakeGateway implements RazorpayGateway {
  orders = new Map<string, { amount: number; currency: string; receipt: string }>();
  payments = new Map<string, RzpPayment>();
  failCreate = false;
  captured: string[] = [];
  private n = 0;
  async createOrder(p: { amountPaise: number; currency: string; receipt: string }) {
    if (this.failCreate) throw new Error("gateway down");
    const id = `order_TEST${String(++this.n).padStart(6, "0")}`;
    this.orders.set(id, { amount: p.amountPaise, currency: p.currency, receipt: p.receipt });
    return { id, amount: p.amountPaise, currency: p.currency, status: "created" };
  }
  setPayment(id: string, orderId: string, status: string, over: Partial<RzpPayment> = {}) {
    const o = this.orders.get(orderId);
    this.payments.set(id, { id, order_id: orderId, status, amount: o?.amount ?? 0, currency: o?.currency ?? "INR", ...over });
  }
  async fetchPayment(id: string) { const p = this.payments.get(id); if (!p) throw new Error("not found"); return p; }
  async fetchOrderPayments(orderId: string) { return [...this.payments.values()].filter((p) => p.order_id === orderId); }
  async capturePayment(id: string) { const p = this.payments.get(id); if (!p) throw new Error("nf"); this.captured.push(id); const c = { ...p, status: "captured" }; this.payments.set(id, c); return c; }
}

export async function setup(envOver: Record<string, string> = {}, withGateway = true) {
  const env = testEnv(envOver);
  if (mongoose.connection.readyState === 0) await mongoose.connect(env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await seedCatalog(env.CATALOG_PATH);
  const gateway = new FakeGateway();
  const paid: string[] = [];
  const app = createApp({ env, gateway: withGateway ? gateway : null, onOrderPaid: (n) => { paid.push(n); } });
  return { env, gateway, paid, app, api: request(app) };
}

export const address = { fullName: "Asha Verma", phone: "+919876543210", line1: "12 MG Road", city: "Indore", state: "Madhya Pradesh", postalCode: "452001", country: "IN" };
export const contact = { name: "Asha Verma", email: "asha@example.com", phone: "+919876543210" };
export const checkoutBody = (items: { slug: string; quantity: number }[] = [{ slug: "bains-circuit", quantity: 50 }]) => ({ items, contact, shippingAddress: address });
