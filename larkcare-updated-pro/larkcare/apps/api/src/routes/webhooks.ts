import express, { Router } from "express";
import { WebhookEvent } from "../models/index.js";
import { verifyWebhookSignature } from "../lib/crypto.js";
import { applyPaymentEntity, type PaymentSideEffects } from "../services/payments.js";
import type { RazorpayGateway, RzpPayment } from "../services/razorpay.js";
import type { Env } from "../config/env.js";

const HANDLED = new Set(["payment.captured", "payment.authorized", "payment.failed", "order.paid"]);

/**
 * Mounted BEFORE express.json(): the signature is computed over the exact raw bytes Razorpay sent,
 * so the body must reach us unparsed.
 */
export function webhookRouter(env: Env, gateway: RazorpayGateway | null, fx: PaymentSideEffects) {
  const r = Router();
  r.post("/razorpay", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    if (!env.RAZORPAY_WEBHOOK_SECRET) { res.status(503).json({ error: { code: "WEBHOOK_NOT_CONFIGURED" } }); return; }
    const signature = req.header("x-razorpay-signature");
    const raw = req.body;
    if (!signature || !Buffer.isBuffer(raw) || !verifyWebhookSignature(raw, signature, env.RAZORPAY_WEBHOOK_SECRET)) {
      res.status(400).json({ error: { code: "INVALID_SIGNATURE" } }); return;
    }
    const eventId = req.header("x-razorpay-event-id");
    if (!eventId) { res.status(400).json({ error: { code: "MISSING_EVENT_ID" } }); return; }

    let body: { event?: string; payload?: { payment?: { entity?: RzpPayment } } };
    try { body = JSON.parse(raw.toString("utf8")); } catch { res.status(400).json({ error: { code: "BAD_JSON" } }); return; }

    // Duplicate protection: the unique index on eventId makes "first delivery wins" atomic.
    try { await WebhookEvent.create({ eventId, event: body.event }); }
    catch (e) {
      if ((e as { code?: number }).code === 11000) { res.status(200).json({ status: "duplicate" }); return; }
      throw e;
    }

    try {
      const entity = body.payload?.payment?.entity;
      if (body.event && HANDLED.has(body.event) && entity) await applyPaymentEntity(entity, gateway, env.RAZORPAY_AUTO_CAPTURE, fx);
      res.status(200).json({ status: "ok" });
    } catch (e) {
      // Processing failed: forget the event id so Razorpay's retry is processed rather than treated as a duplicate.
      await WebhookEvent.deleteOne({ eventId });
      console.error("[webhook] processing failed", (e as Error).message);
      res.status(500).json({ error: { code: "PROCESSING_FAILED" } });
    }
  });
  return r;
}
