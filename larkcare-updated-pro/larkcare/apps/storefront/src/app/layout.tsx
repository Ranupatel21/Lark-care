import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./storefront-design.css";
import { CartProvider } from "@/components/storefront/cart-provider";
import { SiteHeader } from "@/components/storefront/site-header";
import { SiteFooter } from "@/components/storefront/site-footer";
import { loadProductChanges } from "@/lib/live-catalog";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Lark Care — Medical supplies & equipment, Indore", template: "%s | Lark Care" },
  description: "Medical accessories and equipment from Lark Care, Indore: catheters, safety care, test kits, nebulizers and more. Buy listed-price products online or request a quotation.",
  icons: { icon: "/lark-care-official-logo.jpeg" },
  openGraph: { type: "website", siteName: "Lark Care", title: "Lark Care — Medical supplies & equipment", description: "Buy listed-price medical supplies online or request a quotation.", images: ["/lark-care-official-logo.jpeg"] },
};
export const viewport: Viewport = { themeColor: "#000000" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const productChanges = await loadProductChanges();
  return <html lang="en" className="h-full antialiased"><body className="min-h-full flex flex-col"><CartProvider productChanges={productChanges}><SiteHeader />{children}<SiteFooter /></CartProvider></body></html>;
}
