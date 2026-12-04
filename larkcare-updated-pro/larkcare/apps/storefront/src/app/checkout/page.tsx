import type { Metadata } from "next";
import { PageIntro } from "@/components/storefront/page-intro";
import { CheckoutContent } from "@/components/storefront/checkout-content";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export default function CheckoutPage() { return <main><PageIntro eyebrow="Secure checkout" title="Complete your" italic="order." breadcrumb="Checkout" /><div className="page-shell cart-page"><CheckoutContent /></div></main>; }
