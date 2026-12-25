import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, LayoutGrid, PackageCheck } from "lucide-react";
import { categories, categoryHref, getCategoryBrandGroups } from "@/lib/catalog";
import { loadProducts } from "@/lib/live-catalog";
import { InfinityBackdrop } from "@/components/storefront/infinity-backdrop";
import { HomeCategoryGrid, HomeProductShowcase } from "@/components/storefront/home-catalogue";

const featuredSlugs: Record<string, string> = {
  "surgical-disposable-products": "cannula-fixator",
  "surgical-sutures": "meril-mitsu",
  "diagnostic-products": "urine-test-strip-10p",
  "home-healthcare-products": "pratham-easy-compressor-nebulizer",
  "surgical-disposable-syringes": "hucl-disposable-syringe-5ml",
  "urology-nephrology-surgical-disposables": "manish-medi-ureteric-catheter",
  "machine-biochemistry": "edgelabs-edgechem-200",
  "hospital-furniture": "lark-hospicare-lk-a1",
};

const machineCategory = "machine-biochemistry";
const featuredMachineSlugs = [
  featuredSlugs[machineCategory],
  "avecon-automax-200",
  "edgelabs-el-360-smart",
];

export default async function Home() {
  const products = await loadProducts();
  const shelves = categories.map(category => {
    const items = products.filter(product => product.category === category.slug);
    const featured = items.find(product => product.slug === featuredSlugs[category.slug]);
    const remaining = items.filter(product => product !== featured);
    const previews = [...(featured ? [featured] : []), ...remaining.filter(product => product.images.length), ...remaining.filter(product => !product.images.length)].slice(0, 4);
    return { category, count: items.length, previews, brands: getCategoryBrandGroups(category, items) };
  });
  const buyable = products.filter(product => product.purchasable);
  const machines = featuredMachineSlugs.flatMap(slug => {
    const product = products.find(item => item.slug === slug && item.category === machineCategory);
    const photo = product?.images[0];
    return product && photo ? [{ product, photo }] : [];
  });

  return <main>
    <section className="hero-section home-hero">
      <InfinityBackdrop variant="hero" />
      <div className="page-shell hero-content">
        <div className="hero-copy">
          <span className="eyebrow hero-eyebrow"><span className="eyebrow-dot" /> Lark Care · Medical supplies</span>
          <h1>Care deserves<br /><em>consideration.</em></h1>
          <p>Shop medical supplies, diagnostic equipment and hospital furniture. Buy listed-price products or request a quote for your order.</p>
          <div className="hero-actions">
            <Link href="#home-products" className="button-primary">Explore products <ArrowRight size={16} /></Link>
            <Link href="/wholesale" className="button-text">Request a quote <ArrowUpRight size={15} /></Link>
          </div>
        </div>
      </div>
    </section>

    <HomeProductShowcase shelves={shelves} buyable={buyable} />
    <HomeCategoryGrid shelves={shelves} />

    <section className="page-shell home-catalogue-summary" aria-labelledby="home-catalogue-summary-title">
      <h2 id="home-catalogue-summary-title">Catalogue at a glance</h2>
      <dl className="home-catalogue-counts">
        <div>
          <PackageCheck size={20} aria-hidden="true" />
          <dt>Products</dt>
          <dd>{products.length.toLocaleString("en-IN")}</dd>
        </div>
        <div>
          <LayoutGrid size={20} aria-hidden="true" />
          <dt>Categories</dt>
          <dd>{shelves.length.toLocaleString("en-IN")}</dd>
        </div>
      </dl>
    </section>

    <section className="page-shell home-who section-pad" aria-labelledby="home-who-title">
      <div>
        <span className="eyebrow">Who we are</span>
        <h2 id="home-who-title">Rooted in Indore.<br /><em>Focused on care.</em></h2>
      </div>
      <div className="home-who-copy">
        <p>Founded in Indore in 2000, Lark Care supplies medical products to healthcare professionals and individuals. Our catalogue covers surgical supplies, diagnostics, home healthcare equipment and hospital furniture.</p>
        <Link href="/about" className="text-link">Meet Lark Care <ArrowRight size={16} /></Link>
      </div>
    </section>

    <section className="b2b-band" aria-labelledby="home-quote-title">
      <InfinityBackdrop variant="dark" />
      <div className="page-shell home-quote">
        <div className="b2b-band-copy">
          <span className="eyebrow">For healthcare businesses</span>
          <h2 id="home-quote-title">Supply starts with a <em>conversation.</em></h2>
          <p>Share your product list and estimated quantities. Our team can help confirm availability and pricing.</p>
        </div>
        <Link href="/wholesale" className="button-light">Request a quote <ArrowRight size={16} /></Link>
      </div>
    </section>

    {machines.length > 0 && (
      <section className="home-machines section-pad" aria-labelledby="home-machines-title">
        <div className="page-shell">
          <div className="section-heading home-machines-heading">
            <h2 id="home-machines-title">Biochemistry <em>analyzers.</em></h2>
            <Link className="text-link" href={categoryHref(machineCategory)}>Browse all machines <ArrowRight size={16} /></Link>
          </div>
          <div className="home-machine-grid">
            {machines.map(({ product, photo }) => (
              <Link key={product.id} className="home-machine-card" href={`/products/${product.slug}`} aria-labelledby={`home-machine-${product.slug}`}>
                <div className="home-machine-image">
                  <Image src={photo.src} alt={photo.alt} fill sizes="(max-width: 760px) 90vw, (max-width: 1050px) 55vw, 700px" unoptimized={!photo.src.startsWith("/")} />
                </div>
                <div className="home-machine-copy">
                  <h3 id={`home-machine-${product.slug}`}>{product.name}</h3>
                  {product.description && <p>{product.description}</p>}
                  <span className="home-machine-details">View details <ArrowUpRight size={15} aria-hidden="true" /></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    )}
  </main>;
}
