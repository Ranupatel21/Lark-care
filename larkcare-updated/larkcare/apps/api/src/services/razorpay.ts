import Razorpay from "razorpay";
import { razorpayConfigured, type Env } from "../config/env.js";

export type RzpPayment = { id: string; order_id: string; status: string; amount: number; currency: string; error_description?: string | null; error_code?: string | null };
export type RzpOrder = { id: string; amount: number; currency: string; status: string };

/** The only surface of Razorpay the app depends on. Tests inject a fake; production uses the SDK. */
export interface RazorpayGateway {
  createOrder(p: { amountPaise: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<RzpOrder>;
  fetchPayment(paymentId: string): Promise<RzpPayment>;
  fetchOrderPayments(orderId: string): Promise<RzpPayment[]>;
  capturePayment(paymentId: string, amountPaise: number, currency: string): Promise<RzpPayment>;
}

export function createRazorpayGateway(env: Env): RazorpayGateway | null {
  if (!razorpayConfigured(env)) return null;
  const sdk = new Razorpay({ key_id: env.RAZORPAY_KEY_ID as string, key_secret: env.RAZORPAY_KEY_SECRET as string });
  return {
    createOrder: async ({ amountPaise, currency, receipt, notes }) => (await sdk.orders.create({ amount: amountPaise, currency, receipt, notes })) as unknown as RzpOrder,
    fetchPayment: async (id) => (await sdk.payments.fetch(id)) as unknown as RzpPayment,
    fetchOrderPayments: async (id) => ((await sdk.orders.fetchPayments(id)) as unknown as { items: RzpPayment[] }).items,
    capturePayment: async (id, amount, currency) => (await sdk.payments.capture(id, amount, currency)) as unknown as RzpPayment,
  };
}
