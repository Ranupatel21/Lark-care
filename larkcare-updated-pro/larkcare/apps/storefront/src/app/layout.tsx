import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./storefront-design.css";
import { CartProvider } from "@/components/storefront/cart-provider";
import { SiteHeader } from "@/components/storefront/site-header";
import { SiteFooter } from "@/components/storefront/site-footer";
import { categories, getCategoryBrandGroups } from "@/lib/catalog";
import { loadProductChanges, loadProducts } from "@/lib/live-catalog";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Lark Care — Medical supplies & equipment, Indore", template: "%s | Lark Care" },
  description: "Medical accessories and equipment from Lark Care, Indore: catheters, safety care, test kits, nebulizers and more. Buy listed-price products online or request a quotation.",
  icons: { icon: "/lark-care-limited-logo.jpg" },
  openGraph: { type: "website", siteName: "Lark Care", title: "Lark Care — Medical supplies & equipment", description: "Buy listed-price medical supplies online or request a quotation.", images: ["/lark-care-limited-logo.jpg"] },
};
export const viewport: Viewport = { themeColor: "#000000" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [productChanges, products] = await Promise.all([loadProductChanges(), loadProducts()]);
  const categoryBrands = Object.fromEntries(categories.map(category => [category.slug, getCategoryBrandGroups(category, products)]));
  return <html lang="en" className="h-full antialiased"><body className="min-h-full flex flex-col"><CartProvider productChanges={productChanges}><SiteHeader categoryBrands={categoryBrands} />{children}<SiteFooter /></CartProvider></body></html>;
}
