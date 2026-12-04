import type { Metadata } from "next";
import { PageIntro } from "@/components/storefront/page-intro";
import { CartPageContent } from "@/components/storefront/cart-page-content";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };
export default function CartPage() { return <main><PageIntro eyebrow="Lark Care" title="Your" italic="cart." description="Pay online for products with a listed price, and keep a separate quote list for everything else." /><div className="page-shell cart-page"><CartPageContent /></div></main>; }
