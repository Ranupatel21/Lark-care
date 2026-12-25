import { API_URL, ApiError, apiRequest, type Address, type OrderView, type SavedAddress } from "@/lib/api";
import { productImageUrl, type ProductImage, type ProductSpecification } from "@/lib/catalog";

export type AdminProduct = {
  slug: string; name: string; category: string; subcategory: string | null; description: string | null; sourceUrl?: string | null;
  price: number | null; moq: number | null; unit: string | null; quoteOnly: boolean; active: boolean;
  specifications: ProductSpecification[]; storefrontImages?: ProductImage[]; revision?: number;
};
export const fulfillmentOptions = ["unfulfilled", "processing", "shipped", "delivered"] as const;
export const enquiryOptions = ["new", "in_review", "quoted", "closed"] as const;
export type Fulfillment = typeof fulfillmentOptions[number];
export type EnquiryStatus = typeof enquiryOptions[number];
export type AdminOrder = OrderView & { fulfillmentStatus?: Fulfillment; trackingNumber?: string; adminNote?: string };
export type AdminCustomer = { _id: string; name: string; email: string; phone?: string; company?: string; createdAt?: string; addresses: SavedAddress[]; orderCount: number };
export type AdminEnquiry = {
  reference: string; type: "rfq" | "contact"; status: EnquiryStatus; createdAt?: string;
  contact: { name: string; email: string; phone?: string; company?: string; country?: string };
  items: { productSlug: string; name: string; quantity: number }[]; message: string;
};
export type Overview = { products: number; activeProducts: number; orders: number; paidOrders: number; customers: number; openEnquiries: number };
export type AdminPage<T> = { items: T[]; total: number; page: number; pages: number };
export type AdminSection = "products" | "orders" | "customers" | "enquiries";
export type AdminRecord = AdminProduct | AdminOrder | AdminCustomer | AdminEnquiry;

const path = "/api/admin";
export const ADMIN_SESSION_ENDED = "lark-admin-session-ended";
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
const storefront = process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3000";

export const storefrontUrl = (path: string) => new URL(path, storefront).href;
export const adminImageUrl = (src: string) => src.startsWith("/products/") ? storefrontUrl(src) : productImageUrl(src);

async function adminRequest<T>(path: string, init: RequestInit = {}) {
  const base = new URL(API_URL);
  const host = window.location.hostname;
  if (loopback.has(host) && loopback.has(base.hostname)) base.hostname = host;
  try {
    return await apiRequest<T>(path, { ...init, cache: "no-store", credentials: "include" }, null, base.href.replace(/\/$/, ""));
  } catch (error) {
    if (error instanceof ApiError && error.code === "ADMIN_SIGN_IN_REQUIRED") window.dispatchEvent(new Event(ADMIN_SESSION_ENDED));
    throw error;
  }
}
const json = (method: string, data: unknown) => ({ method, body: JSON.stringify(data) });
export const adminApi = {
  login: (email: string, password: string) => adminRequest<void>(`${path}/login`, json("POST", { email, password })),
  logout: () => adminRequest<void>(`${path}/logout`, { method: "POST" }),
  overview: () => adminRequest<Overview>(`${path}/overview`),
  list: (section: AdminSection, query: URLSearchParams) => adminRequest<AdminPage<AdminRecord>>(`${path}/${section}?${query}`),
  saveProduct: (item: AdminProduct, editing: boolean) => adminRequest<{ item: AdminProduct }>(editing ? `${path}/products/${encodeURIComponent(item.slug)}` : `${path}/products`, json(editing ? "PUT" : "POST", item)),
  upload: (file: File) => adminRequest<{ src: string }>(`${path}/images`, { method: "POST", body: file, headers: { "Content-Type": file.type } }),
  saveOrder: (number: string, data: { fulfillmentStatus: Fulfillment; trackingNumber: string; adminNote: string }) =>
    adminRequest<{ item: AdminOrder }>(`${path}/orders/${encodeURIComponent(number)}`, json("PATCH", data)),
  saveEnquiry: (reference: string, status: EnquiryStatus) =>
    adminRequest<{ item: AdminEnquiry }>(`${path}/enquiries/${encodeURIComponent(reference)}`, json("PATCH", { status })),
};

export function addressLine(address: Address) {
  return [address.line1, address.line2, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(", ");
}
