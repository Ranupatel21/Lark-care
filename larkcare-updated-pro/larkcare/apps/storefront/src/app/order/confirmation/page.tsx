import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/storefront/page-intro";
import { OrderConfirmation } from "@/components/storefront/order-confirmation";

export const metadata: Metadata = { title: "Order confirmation", robots: { index: false } };
export default function ConfirmationPage() { return <main><PageIntro eyebrow="Your order" title="Order" italic="status." breadcrumb="Order status" /><div className="page-shell cart-page"><Suspense fallback={<p className="checkout-note">Loading…</p>}><OrderConfirmation /></Suspense></div></main>; }
