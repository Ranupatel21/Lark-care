import { Order, Payment } from "../models/index.js";
import type { RzpPayment, RazorpayGateway } from "./razorpay.js";

export type PaymentOutcome = "paid" | "failed" | "pending" | "mismatch";

export type PaymentSideEffects = { onPaid?: (orderNumber: string) => void | Promise<void> };

/**
 * Single place where an order may become "paid". Called ONLY with data that came from
 * (a) Razorpay's server API, or (b) a webhook whose signature has been verified.
 * It re-checks order id, amount and currency against what we stored when the order was created.
 * Safe to call repeatedly (verify endpoint + webhook race): the paid transition is one atomic update.
 */
export async function applyPaymentEntity(entity: RzpPayment, gateway: RazorpayGateway | null, autoCapture: boolean, fx: PaymentSideEffects = {}): Promise<PaymentOutcome> {
  const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
  if (!payment) return "mismatch";
  if (entity.amount !== payment.amountPaise || entity.currency !== payment.currency) {
    await Payment.updateOne({ _id: payment._id }, { $set: { failureReason: "amount_or_currency_mismatch" } });
    return "mismatch";
  }

  let current = entity;
  if (current.status === "authorized" && autoCapture && gateway) {
    try { current = await gateway.capturePayment(current.id, payment.amountPaise, payment.currency); } catch { /* stays authorized; webhook/sync will retry */ }
  }

  if (current.status === "captured") {
    await Payment.updateOne({ _id: payment._id }, { $set: { status: "captured", razorpayPaymentId: current.id, failureReason: null } });
    const moved = await Order.findOneAndUpdate(
      { _id: payment.order, paymentStatus: { $ne: "paid" } },
      { $set: { status: "paid", paymentStatus: "paid", paidAt: new Date(), payment: payment._id } },
      { new: true },
    );
    if (moved && fx.onPaid) await fx.onPaid(moved.orderNumber);
    return "paid";
  }

  if (current.status === "failed") {
    const reason = current.error_description ?? current.error_code ?? "payment_failed";
    await Payment.updateOne({ _id: payment._id, status: { $ne: "captured" } }, { $set: { status: "failed", failureReason: reason }, $push: { attempts: { paymentId: current.id, status: "failed", error: reason, at: new Date() } } });
    // Never downgrade a paid order; a customer may retry on the same Razorpay order after a failure.
    await Order.updateOne({ _id: payment.order, paymentStatus: { $ne: "paid" } }, { $set: { status: "payment_failed", paymentStatus: "failed" } });
    return "failed";
  }

  if (current.status === "authorized") await Payment.updateOne({ _id: payment._id, status: { $ne: "captured" } }, { $set: { status: "authorized", razorpayPaymentId: current.id } });
  return "pending";
}
