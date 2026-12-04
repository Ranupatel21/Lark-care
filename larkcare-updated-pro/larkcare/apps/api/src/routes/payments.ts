import { Router } from "express";
import { z } from "zod";
import { Order, Payment } from "../models/index.js";
import { AppError } from "../lib/errors.js";
import { randomRef, randomToken, sha256, verifyCheckoutSignature } from "../lib/crypto.js";
import { checkoutInput, verifyInput } from "../lib/schemas.js";
import { optionalAuth } from "../middleware/auth.js";
import { priceCart } from "../services/pricing.js";
import { applyPaymentEntity, type PaymentSideEffects } from "../services/payments.js";
import type { RazorpayGateway } from "../services/razorpay.js";
import { razorpayConfigured, type Env } from "../config/env.js";
import { loadOrderForRequest, serializeOrder } from "./orders.js";

const today = () => new Date().toISOString().slice(0, 10).replaceAll("-", "");

export function paymentsRouter(env: Env, gateway: RazorpayGateway | null, fx: PaymentSideEffects) {
  const r = Router();
  const need = () => { if (!gateway) throw new AppError(503, "PAYMENTS_NOT_CONFIGURED", "Online payments are not configured on this server"); return gateway; };

  /** Which payment methods this deployment can honestly offer. */
  r.get("/providers", (_req, res) => {
    res.json({
      razorpay: { enabled: razorpayConfigured(env) && Boolean(gateway), currency: "INR", countries: ["IN"], mode: env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "live" : "test" },
      international: { provider: env.INTERNATIONAL_PAYMENT_PROVIDER, enabled: false, message: "International card payments are not enabled. Please request a quotation for export orders." },
    });
  });

  /**
   * Step 1-4 of the flow: validate cart -> recompute amount from trusted data -> create Order(pending) -> create Razorpay order.
   * The browser supplies only product slugs and quantities.
   */
  r.post("/razorpay/order", optionalAuth(env.JWT_SECRET), async (req, res) => {
    const gw = need();
    const body = checkoutInput.parse(req.body);
    if (body.shippingAddress.country !== "IN" || (body.billingAddress && body.billingAddress.country !== "IN")) {
      throw new AppError(422, "INTERNATIONAL_NOT_SUPPORTED", "Online payment is available for India only. Please request a quotation for international orders.");
    }
    const pricing = await priceCart(body.items.map((i) => ({ slug: i.slug, quantity: i.quantity })), env);
    const accessToken = randomToken();
    let order;
    for (let attempt = 0; ; attempt++) {
      try {
        order = await Order.create({
          orderNumber: `LC-${today()}-${randomRef()}`, customer: req.customerId, accessTokenHash: sha256(accessToken),
          contact: body.contact, shippingAddress: body.shippingAddress, billingAddress: body.billingAddress ?? body.shippingAddress,
          lines: pricing.lines.map(({ moq: _m, ...l }) => (void _m, l)), subtotalPaise: pricing.subtotalPaise, shippingPaise: pricing.shippingPaise, taxPaise: pricing.taxPaise, totalPaise: pricing.totalPaise,
        });
        break;
      } catch (e) {
        if ((e as { code?: number }).code === 11000 && attempt < 3) continue;
        throw e;
      }
    }
    let rzp;
    try {
      rzp = await gw.createOrder({ amountPaise: pricing.totalPaise, currency: "INR", receipt: order.orderNumber, notes: { orderNumber: order.orderNumber } });
    } catch (e) {
      await Order.updateOne({ _id: order._id }, { $set: { status: "cancelled" } });
      console.error("[razorpay] order creation failed", (e as Error).message);
      throw new AppError(502, "GATEWAY_ERROR", "Could not start the payment. Please try again.");
    }
    const payment = await Payment.create({ order: order._id, razorpayOrderId: rzp.id, amountPaise: pricing.totalPaise, currency: "INR" });
    await Order.updateOne({ _id: order._id }, { $set: { payment: payment._id } });
    res.status(201).json({
      orderNumber: order.orderNumber, accessToken,
      pricing: { subtotalPaise: pricing.subtotalPaise, shippingPaise: pricing.shippingPaise, taxPaise: pricing.taxPaise, totalPaise: pricing.totalPaise },
      razorpay: { keyId: env.RAZORPAY_KEY_ID, orderId: rzp.id, amount: pricing.totalPaise, currency: "INR" },
      prefill: { name: body.contact.name, email: body.contact.email, contact: body.contact.phone },
    });
  });

  /** Steps 7-9: signature check, then confirmation from Razorpay's server API. The browser callback alone never marks an order paid. */
  r.post("/razorpay/verify", async (req, res) => {
    const gw = need();
    const body = verifyInput.parse(req.body);
    const payment = await Payment.findOne({ razorpayOrderId: body.razorpay_order_id });
    if (!payment) throw new AppError(404, "NOT_FOUND", "Payment not found");
    if (!verifyCheckoutSignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature, env.RAZORPAY_KEY_SECRET as string)) {
      throw new AppError(400, "INVALID_SIGNATURE", "Payment signature could not be verified");
    }
    const order = await Order.findById(payment.order);
    let status: string;
    try {
      const entity = await gw.fetchPayment(body.razorpay_payment_id);
      status = entity.order_id === body.razorpay_order_id ? await applyPaymentEntity(entity, gw, env.RAZORPAY_AUTO_CAPTURE, fx) : "mismatch";
    } catch (e) {
      console.error("[razorpay] fetch payment failed", (e as Error).message);
      res.status(202).json({ status: "pending", orderNumber: order?.orderNumber });
      return; // webhook will finalise
    }
    if (status === "mismatch") throw new AppError(409, "PAYMENT_MISMATCH", "Payment does not match this order");
    res.json({ status, orderNumber: order?.orderNumber });
  });

  /** Pull the authoritative state from Razorpay (used after a failed/dismissed checkout and by the confirmation page). */
  r.post("/razorpay/sync", optionalAuth(env.JWT_SECRET), async (req, res) => {
    const gw = need();
    const { orderNumber, token } = z.object({ orderNumber: z.string().min(5).max(40), token: z.string().max(200).optional() }).parse(req.body);
    const order = await loadOrderForRequest(req, orderNumber, token);
    const payment = await Payment.findById(order.payment);
    if (payment && order.paymentStatus !== "paid") {
      try {
        const items = await gw.fetchOrderPayments(payment.razorpayOrderId);
        const pick = items.find((p) => p.status === "captured") ?? items.find((p) => p.status === "authorized") ?? items[items.length - 1];
        if (pick) await applyPaymentEntity(pick, gw, env.RAZORPAY_AUTO_CAPTURE, fx);
      } catch (e) { console.error("[razorpay] sync failed", (e as Error).message); }
    }
    res.json({ order: serializeOrder((await Order.findById(order._id)) ?? order) });
  });
  return r;
}
