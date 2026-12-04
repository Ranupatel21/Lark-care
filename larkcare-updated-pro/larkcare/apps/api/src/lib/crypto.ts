import crypto from "node:crypto";

const hmac = (secret: string, data: string | Buffer) => crypto.createHmac("sha256", secret).update(data).digest("hex");

export function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Razorpay Checkout signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  return safeEqualHex(hmac(keySecret, `${orderId}|${paymentId}`), signature);
}

/** Razorpay webhook signature: HMAC_SHA256(raw request body, webhook_secret). Must use the RAW bytes. */
export function verifyWebhookSignature(rawBody: Buffer, signature: string, webhookSecret: string): boolean {
  return safeEqualHex(hmac(webhookSecret, rawBody), signature);
}

export const signCheckout = (orderId: string, paymentId: string, secret: string) => hmac(secret, `${orderId}|${paymentId}`);
export const signWebhook = (raw: string | Buffer, secret: string) => hmac(secret, raw);
export const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
export const randomToken = () => crypto.randomBytes(24).toString("hex");
export const randomRef = (len = 6) => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.randomBytes(len), (b) => alphabet[b % alphabet.length]).join("");
};
