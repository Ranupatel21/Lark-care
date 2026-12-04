import { afterAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { Order, Payment, WebhookEvent } from "../src/models/index.js";
import { signCheckout, signWebhook } from "../src/lib/crypto.js";
import { KEY_SECRET, WEBHOOK_SECRET, address, checkoutBody, contact, setup } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => { ctx = await setup({ SHIPPING_FLAT_INR: "100", FREE_SHIPPING_THRESHOLD_INR: "50000" }); });
afterAll(async () => { await mongoose.disconnect(); });

const startCheckout = async (items?: { slug: string; quantity: number }[]) => {
  const res = await ctx.api.post("/api/payments/razorpay/order").send(checkoutBody(items));
  expect(res.status).toBe(201);
  return res.body as { orderNumber: string; accessToken: string; razorpay: { orderId: string; amount: number; keyId: string }; pricing: { totalPaise: number } };
};
const webhook = (event: string, payment: object, id = `evt_${Math.random().toString(36).slice(2)}`, secret = WEBHOOK_SECRET) => {
  const raw = JSON.stringify({ event, payload: { payment: { entity: payment } } });
  return ctx.api.post("/api/webhooks/razorpay").set("content-type", "application/json").set("x-razorpay-signature", signWebhook(raw, secret)).set("x-razorpay-event-id", id).send(raw);
};

describe("catalogue", () => {
  it("serves 7 categories / 110 products and flags quote-only items", async () => {
    const c = await ctx.api.get("/api/categories");
    expect(c.body.categories).toHaveLength(7);
    expect(c.body.categories.reduce((n: number, x: { productCount: number }) => n + x.productCount, 0)).toBe(110);
    const priced = await ctx.api.get("/api/products/bain-circuit");
    expect(priced.body.product).toMatchObject({ purchasable: true, price: 220, moq: 50 });
    const quote = await ctx.api.get("/api/products/hiv-1-hiv-2-antibody-test");
    expect(quote.body.product.purchasable).toBe(false);
    expect((await ctx.api.get("/api/products/nope")).status).toBe(404);
  });
  it("filters by category and paginates", async () => {
    const r = await ctx.api.get("/api/products?category=anesthesia-respiratory-care&limit=5");
    expect(r.body.total).toBe(28); expect(r.body.products).toHaveLength(5); expect(r.body.pages).toBe(6);
  });
});

describe("cart pricing (server is the source of truth)", () => {
  it("prices from the database and ignores any browser-sent price", async () => {
    const r = await ctx.api.post("/api/cart/validate").send({ items: [{ slug: "bain-circuit", quantity: 50, price: 1, unitPricePaise: 100 }] });
    expect(r.status).toBe(200);
    expect(r.body.pricing).toMatchObject({ subtotalPaise: 1_100_000, shippingPaise: 10_000, totalPaise: 1_110_000 }); // 50 x 220 = 11,000 < 50,000 free-shipping threshold
  });
  it("waives shipping at or above the free-shipping threshold", async () => {
    const r = await ctx.api.post("/api/cart/validate").send({ items: [{ slug: "bain-circuit", quantity: 250 }] }); // 55,000
    expect(r.body.pricing).toMatchObject({ subtotalPaise: 5_500_000, shippingPaise: 0, totalPaise: 5_500_000 });
  });
  it("charges configured shipping below the free threshold and handles decimal prices exactly", async () => {
    const r = await ctx.api.post("/api/cart/validate").send({ items: [{ slug: "transducer-protector", quantity: 100 }] }); // 100 x 5.5
    expect(r.body.pricing).toMatchObject({ subtotalPaise: 55_000, shippingPaise: 10_000, totalPaise: 65_000, shippingConfigured: true });
  });
  it("rejects quote-only products, unknown products and quantities below MOQ", async () => {
    const r = await ctx.api.post("/api/cart/validate").send({ items: [{ slug: "hiv-1-hiv-2-antibody-test", quantity: 5 }, { slug: "ghost", quantity: 1 }, { slug: "bain-circuit", quantity: 2 }] });
    expect(r.status).toBe(422);
    expect(r.body.error.details.map((d: { code: string }) => d.code).sort()).toEqual(["BELOW_MOQ", "QUOTE_ONLY", "UNKNOWN_PRODUCT"]);
  });
  it("merges duplicate lines before checking MOQ", async () => {
    const r = await ctx.api.post("/api/cart/validate").send({ items: [{ slug: "bain-circuit", quantity: 30 }, { slug: "bain-circuit", quantity: 20 }] });
    expect(r.status).toBe(200); expect(r.body.pricing.lines).toHaveLength(1);
  });
});

describe("create payment order", () => {
  it("creates a pending order and a Razorpay order for the server-computed amount", async () => {
    const body = { ...checkoutBody(), amount: 1, totalPaise: 1 }; // tampered totals
    const res = await ctx.api.post("/api/payments/razorpay/order").send(body);
    expect(res.status).toBe(201);
    expect(res.body.razorpay).toMatchObject({ amount: 1_110_000, currency: "INR", keyId: "rzp_test_dummy" });
    expect(JSON.stringify(res.body)).not.toContain(KEY_SECRET);
    const order = await Order.findOne({ orderNumber: res.body.orderNumber });
    expect(order).toMatchObject({ status: "pending_payment", paymentStatus: "pending", totalPaise: 1_110_000 });
    expect(await Payment.countDocuments({ razorpayOrderId: res.body.razorpay.orderId, status: "created" })).toBe(1);
  });
  it("refuses quote-only products and international addresses", async () => {
    expect((await ctx.api.post("/api/payments/razorpay/order").send(checkoutBody([{ slug: "hiv-1-hiv-2-antibody-test", quantity: 1 }]))).body.error.code).toBe("CART_INVALID");
    const intl = await ctx.api.post("/api/payments/razorpay/order").send({ ...checkoutBody(), shippingAddress: { ...address, country: "US", postalCode: "10001" } });
    expect(intl.status).toBe(422); expect(intl.body.error.code).toBe("INTERNATIONAL_NOT_SUPPORTED");
  });
  it("validates customer details", async () => {
    const r = await ctx.api.post("/api/payments/razorpay/order").send({ ...checkoutBody(), contact: { ...contact, email: "nope" }, shippingAddress: { ...address, postalCode: "12" } });
    expect(r.status).toBe(400); expect(r.body.error.details.length).toBeGreaterThanOrEqual(2);
  });
  it("cancels the order and returns 502 when the gateway is down", async () => {
    ctx.gateway.failCreate = true;
    const r = await ctx.api.post("/api/payments/razorpay/order").send(checkoutBody());
    expect(r.status).toBe(502);
    expect(await Order.countDocuments({ status: "cancelled" })).toBe(1);
  });
  it("returns 503 when payments are not configured", async () => {
    const c2 = await setup({}, false);
    expect((await c2.api.post("/api/payments/razorpay/order").send(checkoutBody())).body.error.code).toBe("PAYMENTS_NOT_CONFIGURED");
  });
});

describe("verify payment", () => {
  it("rejects a bad signature without changing the order", async () => {
    const s = await startCheckout();
    ctx.gateway.setPayment("pay_1", s.razorpay.orderId, "captured");
    const r = await ctx.api.post("/api/payments/razorpay/verify").send({ razorpay_order_id: s.razorpay.orderId, razorpay_payment_id: "pay_1", razorpay_signature: "f".repeat(64) });
    expect(r.status).toBe(400); expect(r.body.error.code).toBe("INVALID_SIGNATURE");
    expect((await Order.findOne({ orderNumber: s.orderNumber }))?.paymentStatus).toBe("pending");
  });
  it("marks the order paid only after signature AND Razorpay confirm capture", async () => {
    const s = await startCheckout();
    ctx.gateway.setPayment("pay_ok1", s.razorpay.orderId, "captured");
    const r = await ctx.api.post("/api/payments/razorpay/verify").send({ razorpay_order_id: s.razorpay.orderId, razorpay_payment_id: "pay_ok1", razorpay_signature: signCheckout(s.razorpay.orderId, "pay_ok1", KEY_SECRET) });
    expect(r.body).toMatchObject({ status: "paid", orderNumber: s.orderNumber });
    expect(await Order.findOne({ orderNumber: s.orderNumber })).toMatchObject({ status: "paid", paymentStatus: "paid" });
    expect(ctx.paid).toEqual([s.orderNumber]);
  });
  it("a valid signature alone does not pay the order if Razorpay says it is not captured", async () => {
    const s = await startCheckout();
    ctx.gateway.setPayment("pay_auth", s.razorpay.orderId, "authorized");
    const r = await ctx.api.post("/api/payments/razorpay/verify").send({ razorpay_order_id: s.razorpay.orderId, razorpay_payment_id: "pay_auth", razorpay_signature: signCheckout(s.razorpay.orderId, "pay_auth", KEY_SECRET) });
    expect(r.body.status).toBe("pending");
    expect((await Order.findOne({ orderNumber: s.orderNumber }))?.paymentStatus).toBe("pending");
  });
  it("captures an authorized payment when auto-capture is enabled", async () => {
    const c2 = await setup({ RAZORPAY_AUTO_CAPTURE: "true" });
    const res = await c2.api.post("/api/payments/razorpay/order").send(checkoutBody());
    c2.gateway.setPayment("pay_cap", res.body.razorpay.orderId, "authorized");
    const r = await c2.api.post("/api/payments/razorpay/verify").send({ razorpay_order_id: res.body.razorpay.orderId, razorpay_payment_id: "pay_cap", razorpay_signature: signCheckout(res.body.razorpay.orderId, "pay_cap", KEY_SECRET) });
    expect(r.body.status).toBe("paid"); expect(c2.gateway.captured).toEqual(["pay_cap"]);
  });
  it("rejects a payment whose amount differs from the stored order amount", async () => {
    const s = await startCheckout();
    ctx.gateway.setPayment("pay_low", s.razorpay.orderId, "captured", { amount: 100 });
    const r = await ctx.api.post("/api/payments/razorpay/verify").send({ razorpay_order_id: s.razorpay.orderId, razorpay_payment_id: "pay_low", razorpay_signature: signCheckout(s.razorpay.orderId, "pay_low", KEY_SECRET) });
    expect(r.status).toBe(409);
    expect((await Order.findOne({ orderNumber: s.orderNumber }))?.paymentStatus).toBe("pending");
  });
  it("stays pending (202) when Razorpay cannot be reached, leaving finalisation to the webhook", async () => {
    const s = await startCheckout();
    const r = await ctx.api.post("/api/payments/razorpay/verify").send({ razorpay_order_id: s.razorpay.orderId, razorpay_payment_id: "pay_unknown", razorpay_signature: signCheckout(s.razorpay.orderId, "pay_unknown", KEY_SECRET) });
    expect(r.status).toBe(202); expect(r.body.status).toBe("pending");
  });
  it("is idempotent when verify and webhook race: the order is finalised exactly once", async () => {
    const s = await startCheckout();
    ctx.gateway.setPayment("pay_race", s.razorpay.orderId, "captured");
    const entity = { id: "pay_race", order_id: s.razorpay.orderId, status: "captured", amount: s.razorpay.amount, currency: "INR" };
    await Promise.all([
      ctx.api.post("/api/payments/razorpay/verify").send({ razorpay_order_id: s.razorpay.orderId, razorpay_payment_id: "pay_race", razorpay_signature: signCheckout(s.razorpay.orderId, "pay_race", KEY_SECRET) }),
      webhook("payment.captured", entity), webhook("order.paid", entity),
    ]);
    expect(ctx.paid).toEqual([s.orderNumber]);
  });
});

describe("razorpay webhook", () => {
  it("rejects missing or wrong signatures and never touches the order", async () => {
    const s = await startCheckout();
    const entity = { id: "pay_w0", order_id: s.razorpay.orderId, status: "captured", amount: s.razorpay.amount, currency: "INR" };
    expect((await webhook("payment.captured", entity, "evt_bad", "wrong_secret")).status).toBe(400);
    expect((await ctx.api.post("/api/webhooks/razorpay").set("content-type", "application/json").send(JSON.stringify({ event: "payment.captured" }))).status).toBe(400);
    expect((await Order.findOne({ orderNumber: s.orderNumber }))?.paymentStatus).toBe("pending");
  });
  it("verifies against the raw body: a re-serialised body with the original signature is rejected", async () => {
    const s = await startCheckout();
    const entity = { id: "pay_raw", order_id: s.razorpay.orderId, status: "captured", amount: s.razorpay.amount, currency: "INR" };
    const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity } } });
    const res = await ctx.api.post("/api/webhooks/razorpay").set("content-type", "application/json").set("x-razorpay-signature", signWebhook(raw, WEBHOOK_SECRET)).set("x-razorpay-event-id", "evt_raw").send(JSON.stringify(JSON.parse(raw), null, 2));
    expect(res.status).toBe(400);
  });
  it("marks the order paid on payment.captured and ignores a duplicate delivery", async () => {
    const s = await startCheckout();
    const entity = { id: "pay_w1", order_id: s.razorpay.orderId, status: "captured", amount: s.razorpay.amount, currency: "INR" };
    expect((await webhook("payment.captured", entity, "evt_same")).body.status).toBe("ok");
    expect((await webhook("payment.captured", entity, "evt_same")).body.status).toBe("duplicate");
    expect(ctx.paid).toEqual([s.orderNumber]);
    expect(await WebhookEvent.countDocuments({ eventId: "evt_same" })).toBe(1);
    expect(await Order.findOne({ orderNumber: s.orderNumber })).toMatchObject({ status: "paid" });
  });
  it("records failures, allows a later successful retry, and never downgrades a paid order", async () => {
    const s = await startCheckout();
    const base = { order_id: s.razorpay.orderId, amount: s.razorpay.amount, currency: "INR" };
    await webhook("payment.failed", { ...base, id: "pay_f1", status: "failed", error_description: "Card declined" });
    expect(await Order.findOne({ orderNumber: s.orderNumber })).toMatchObject({ status: "payment_failed", paymentStatus: "failed" });
    expect(await Payment.findOne({ razorpayOrderId: s.razorpay.orderId })).toMatchObject({ status: "failed", failureReason: "Card declined" });
    await webhook("payment.captured", { ...base, id: "pay_f2", status: "captured" });
    expect((await Order.findOne({ orderNumber: s.orderNumber }))?.paymentStatus).toBe("paid");
    await webhook("payment.failed", { ...base, id: "pay_f3", status: "failed" }); // late, stale failure
    expect((await Order.findOne({ orderNumber: s.orderNumber }))?.paymentStatus).toBe("paid");
    expect((await Payment.findOne({ razorpayOrderId: s.razorpay.orderId }))?.status).toBe("captured");
  });
  it("ignores a webhook whose amount does not match the stored order", async () => {
    const s = await startCheckout();
    await webhook("payment.captured", { id: "pay_x", order_id: s.razorpay.orderId, status: "captured", amount: 5, currency: "INR" });
    expect((await Order.findOne({ orderNumber: s.orderNumber }))?.paymentStatus).toBe("pending");
  });
  it("acknowledges unrelated events and refuses when no webhook secret is configured", async () => {
    expect((await webhook("refund.created", { id: "x", order_id: "y", status: "x", amount: 1, currency: "INR" })).status).toBe(200);
    const c2 = await setup({ RAZORPAY_WEBHOOK_SECRET: "" });
    expect((await c2.api.post("/api/webhooks/razorpay").set("content-type", "application/json").send("{}")).status).toBe(503);
  });
});

describe("order access and sync", () => {
  it("lets the holder of the access token read the order, and nobody else", async () => {
    const s = await startCheckout();
    expect((await ctx.api.get(`/api/orders/${s.orderNumber}?token=${s.accessToken}`)).body.order).toMatchObject({ orderNumber: s.orderNumber, totalPaise: 1_110_000 });
    expect((await ctx.api.get(`/api/orders/${s.orderNumber}`)).status).toBe(404);
    expect((await ctx.api.get(`/api/orders/${s.orderNumber}?token=wrong`)).status).toBe(404);
    expect(JSON.stringify((await ctx.api.get(`/api/orders/${s.orderNumber}?token=${s.accessToken}`)).body)).not.toContain("accessTokenHash");
  });
  it("sync pulls the authoritative payment state from Razorpay", async () => {
    const s = await startCheckout();
    ctx.gateway.setPayment("pay_s", s.razorpay.orderId, "failed", { error_description: "Insufficient funds" });
    let r = await ctx.api.post("/api/payments/razorpay/sync").send({ orderNumber: s.orderNumber, token: s.accessToken });
    expect(r.body.order.status).toBe("payment_failed");
    ctx.gateway.setPayment("pay_s2", s.razorpay.orderId, "captured");
    r = await ctx.api.post("/api/payments/razorpay/sync").send({ orderNumber: s.orderNumber, token: s.accessToken });
    expect(r.body.order.status).toBe("paid");
    expect((await ctx.api.post("/api/payments/razorpay/sync").send({ orderNumber: s.orderNumber, token: "bad" })).status).toBe(404);
  });
  it("reports the payment methods this deployment can honestly offer", async () => {
    const r = await ctx.api.get("/api/payments/providers");
    expect(r.body.razorpay).toMatchObject({ enabled: true, mode: "test" });
    expect(r.body.international).toMatchObject({ provider: "none", enabled: false });
  });
});

describe("customers, addresses and orders", () => {
  const reg = { name: "Asha Verma", email: "Asha@Example.com", password: "Passw0rdOK" };
  it("registers, logs in, rejects bad credentials and duplicates", async () => {
    const r = await ctx.api.post("/api/auth/register").send(reg);
    expect(r.status).toBe(201); expect(r.body.customer.email).toBe("asha@example.com"); expect(JSON.stringify(r.body)).not.toContain("passwordHash");
    expect((await ctx.api.post("/api/auth/register").send(reg)).status).toBe(409);
    expect((await ctx.api.post("/api/auth/register").send({ ...reg, email: "b@example.com", password: "short" })).status).toBe(400);
    expect((await ctx.api.post("/api/auth/login").send({ email: reg.email, password: "wrong" })).status).toBe(401);
    const l = await ctx.api.post("/api/auth/login").send({ email: reg.email, password: reg.password });
    expect((await ctx.api.get("/api/auth/me").set("Authorization", `Bearer ${l.body.token}`)).body.customer.name).toBe("Asha Verma");
    expect((await ctx.api.get("/api/auth/me")).status).toBe(401);
  });
  it("manages addresses with a single default shipping address", async () => {
    const { body } = await ctx.api.post("/api/auth/register").send(reg);
    const auth = { Authorization: `Bearer ${body.token}` };
    const a1 = await ctx.api.post("/api/addresses").set(auth).send({ ...address, isDefaultShipping: true });
    const a2 = await ctx.api.post("/api/addresses").set(auth).send({ ...address, line1: "99 Other Street", isDefaultShipping: true });
    const list = (await ctx.api.get("/api/addresses").set(auth)).body.addresses;
    expect(list.filter((a: { isDefaultShipping: boolean }) => a.isDefaultShipping)).toHaveLength(1);
    expect(list.find((a: { isDefaultShipping: boolean }) => a.isDefaultShipping).line1).toBe("99 Other Street");
    expect((await ctx.api.put(`/api/addresses/${a1.body.address._id}`).set(auth).send({ ...address, city: "Bhopal" })).body.address.city).toBe("Bhopal");
    expect((await ctx.api.delete(`/api/addresses/${a2.body.address._id}`).set(auth)).status).toBe(204);
    expect((await ctx.api.get("/api/addresses")).status).toBe(401);
  });
  it("links orders to the signed-in customer and lists only their own", async () => {
    const { body } = await ctx.api.post("/api/auth/register").send(reg);
    const auth = { Authorization: `Bearer ${body.token}` };
    const res = await ctx.api.post("/api/payments/razorpay/order").set(auth).send(checkoutBody());
    expect((await ctx.api.get("/api/orders").set(auth)).body.orders.map((o: { orderNumber: string }) => o.orderNumber)).toEqual([res.body.orderNumber]);
    expect((await ctx.api.get(`/api/orders/${res.body.orderNumber}`).set(auth)).status).toBe(200);
    const other = await ctx.api.post("/api/auth/register").send({ ...reg, email: "other@example.com" });
    expect((await ctx.api.get(`/api/orders/${res.body.orderNumber}`).set({ Authorization: `Bearer ${other.body.token}` })).status).toBe(404);
  });
});

describe("RFQ / quotations", () => {
  it("accepts quote requests for any catalogue product, including quote-only ones", async () => {
    const r = await ctx.api.post("/api/rfq").send({ contact: { name: "Dr Rao", email: "rao@clinic.in", company: "Rao Clinic" }, items: [{ slug: "hiv-1-hiv-2-antibody-test", quantity: 500 }], message: "Need export pricing" });
    expect(r.status).toBe(201); expect(r.body.reference).toMatch(/^RFQ-\d{8}-[A-Z0-9]{6}$/);
  });
  it("rejects empty requests and unknown products; supports plain contact messages", async () => {
    expect((await ctx.api.post("/api/rfq").send({ contact: { name: "Dr Rao", email: "rao@clinic.in" } })).status).toBe(400);
    expect((await ctx.api.post("/api/rfq").send({ contact: { name: "Dr Rao", email: "rao@clinic.in" }, items: [{ slug: "ghost", quantity: 1 }] })).status).toBe(422);
    expect((await ctx.api.post("/api/rfq").send({ type: "contact", contact: { name: "Dr Rao", email: "rao@clinic.in" }, message: "Hello" })).status).toBe(201);
  });
});

describe("platform", () => {
  it("health never leaks secrets; unknown routes and bad JSON return JSON errors", async () => {
    const h = await ctx.api.get("/api/health");
    expect(h.body).toMatchObject({ status: "ok", db: "up", razorpayConfigured: true });
    expect(JSON.stringify(h.body)).not.toContain(KEY_SECRET);
    expect((await ctx.api.get("/api/nope")).body.error.code).toBe("NOT_FOUND");
    expect((await ctx.api.post("/api/auth/login").set("content-type", "application/json").send("{bad")).body.error.code).toBe("BAD_JSON");
  });
});
