import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategoryForProduct, getProduct, productSummary, products } from "@/lib/catalog";
import { ProductDetail } from "@/components/storefront/product-detail";

export function generateStaticParams() { return products.map(({ slug }) => ({ slug })); }
export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params; const product = getProduct(slug);
  if (!product) return { title: "Product not found" };
  const description = productSummary(product) ?? `${product.name} from Lark Care, Indore.`;
  return { title: product.name, description, alternates: { canonical: `/products/${slug}` }, openGraph: { title: product.name, description, images: product.images[0] ? [product.images[0].src] : undefined } };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params; const product = getProduct(slug); if (!product) notFound();
  const jsonLd = { "@context": "https://schema.org", "@type": "Product", name: product.name, category: getCategoryForProduct(product)?.name, description: productSummary(product) ?? undefined, brand: { "@type": "Brand", name: "Lark Care" },
    image: product.images.map((i) => i.src), ...(product.purchasable && product.price !== null ? { offers: { "@type": "Offer", priceCurrency: "INR", price: product.price, availability: "https://schema.org/InStock" } } : {}) };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} /><ProductDetail key={product.id} product={product} /></>;
}
