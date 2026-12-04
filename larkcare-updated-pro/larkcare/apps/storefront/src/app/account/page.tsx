import type { Metadata } from "next";
import { PageIntro } from "@/components/storefront/page-intro";
import { AccountContent } from "@/components/storefront/account-content";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };
export default function AccountPage() { return <main><PageIntro eyebrow="Account" title="Your" italic="account." breadcrumb="Account" /><div className="page-shell cart-page"><AccountContent /></div></main>; }
