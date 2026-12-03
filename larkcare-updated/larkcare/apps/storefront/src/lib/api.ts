/** Thin client for the Lark Care API. The browser never sends prices; only product slugs and quantities. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
const TOKEN_KEY = "lark-care-token";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

export const auth = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY)),
  set: (token: string) => window.localStorage.setItem(TOKEN_KEY, token),
  clear: () => window.localStorage.removeItem(TOKEN_KEY),
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = auth.get();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  } catch {
    throw new ApiError(0, "NETWORK", "We couldn't reach the Lark Care server. Please check your connection and try again.");
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error?.code ?? "ERROR", body?.error?.message ?? "Something went wrong", body?.error?.details);
  return body as T;
}
const post = <T,>(path: string, data: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(data) });

export type CartItem = { slug: string; quantity: number };
export type PricedLine = { productSlug: string; name: string; unit: string; quantity: number; unitPricePaise: number; lineTotalPaise: number };
export type Pricing = { lines: PricedLine[]; subtotalPaise: number; shippingPaise: number; shippingConfigured: boolean; taxPaise: number; taxConfigured: boolean; totalPaise: number };
export type Address = { fullName: string; phone: string; line1: string; line2?: string; city: string; state: string; postalCode: string; country: string };
export type Contact = { name: string; email: string; phone: string; company?: string; gstin?: string };
export type OrderView = {
  orderNumber: string; status: "pending_payment" | "paid" | "payment_failed" | "cancelled"; paymentStatus: "pending" | "paid" | "failed";
  lines: PricedLine[]; subtotalPaise: number; shippingPaise: number; taxPaise: number; totalPaise: number; paidAt?: string; createdAt?: string;
  contact: Contact; shippingAddress: Address; billingAddress: Address;
};
export type Providers = { razorpay: { enabled: boolean; mode: "test" | "live" }; international: { enabled: boolean; message: string } };
export type Customer = { id: string; name: string; email: string };

export const api = {
  validateCart: (items: CartItem[]) => post<{ pricing: Pricing }>("/api/cart/validate", { items }),
  providers: () => request<Providers>("/api/payments/providers"),
  createPaymentOrder: (data: { items: CartItem[]; contact: Contact; shippingAddress: Address; billingAddress?: Address }) =>
    post<{ orderNumber: string; accessToken: string; razorpay: { keyId: string; orderId: string; amount: number; currency: string }; prefill: { name: string; email: string; contact: string } }>("/api/payments/razorpay/order", data),
  verifyPayment: (data: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
    post<{ status: "paid" | "pending" | "failed"; orderNumber: string }>("/api/payments/razorpay/verify", data),
  syncOrder: (orderNumber: string, token?: string) => post<{ order: OrderView }>("/api/payments/razorpay/sync", { orderNumber, token }),
  getOrder: (orderNumber: string, token?: string) => request<{ order: OrderView }>(`/api/orders/${encodeURIComponent(orderNumber)}${token ? `?token=${encodeURIComponent(token)}` : ""}`),
  myOrders: () => request<{ orders: OrderView[] }>("/api/orders"),
  submitRfq: (data: { type: "rfq" | "contact"; contact: { name: string; email: string; phone?: string; company?: string; country?: string }; items: CartItem[]; message: string }) =>
    post<{ reference: string }>("/api/rfq", data),
  register: (data: { name: string; email: string; password: string; phone?: string }) => post<{ token: string; customer: Customer }>("/api/auth/register", data),
  login: (data: { email: string; password: string }) => post<{ token: string; customer: Customer }>("/api/auth/login", data),
  me: () => request<{ customer: Customer }>("/api/auth/me"),
};
