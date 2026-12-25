import Link from "next/link";
import { ArrowRight, ArrowUpRight, Globe2, HeartPulse, PackageCheck, Stethoscope } from "lucide-react";
import { categories } from "@/lib/catalog";
import { loadProducts } from "@/lib/live-catalog";
import { InfinityBackdrop } from "@/components/storefront/infinity-backdrop";
import { HomeCategoryGrid, HomeProductShowcase } from "@/components/storefront/home-catalogue";
import { Reveal } from "@/components/storefront/reveal";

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

export default async function Home() {
  const products = await loadProducts();
  const shelves = categories.map(category => {
    const items = products.filter(product => product.category === category.slug);
    const featured = items.find(product => product.slug === featuredSlugs[category.slug]);
    const remaining = items.filter(product => product !== featured);
    const previews = [...(featured ? [featured] : []), ...remaining.filter(product => product.images.length), ...remaining.filter(product => !product.images.length)].slice(0, 4);
    return { category, count: items.length, previews };
  });
  const buyable = products.filter(product => product.purchasable);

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
        <dl className="hero-catalogue-stats">
          <div><dt>{products.length}</dt><dd>Products</dd></div>
          <div><dt>{categories.length}</dt><dd>Categories</dd></div>
        </dl>
      </div>
    </section>

    <HomeProductShowcase shelves={shelves} buyable={buyable} />
    <HomeCategoryGrid shelves={shelves} />

    <section className="b2b-band"><InfinityBackdrop variant="dark" /><div className="page-shell b2b-band-inner"><div className="b2b-band-kicker"><span className="eyebrow">For healthcare businesses</span><span className="b2b-band-mark"><Globe2 size={18} /></span></div><div className="b2b-band-copy"><h2>Supply starts<br />with a <em>conversation.</em></h2><p>Share the products and quantities you need. Lark Care’s team can help confirm availability and pricing.</p><Link href="/wholesale" className="button-light">Request a quote <ArrowRight size={16} /></Link></div><div className="b2b-band-aside"><span>01</span><p>Tell us what<br />you are sourcing</p><i /><span>02</span><p>Discuss your<br />requirements</p><i /><span>03</span><p>Receive a<br />tailored quote</p></div><span className="b2b-watermark">LC</span></div></section>

    <section className="why-section section-pad"><div className="page-shell"><Reveal><div className="section-heading"><div><span className="eyebrow">04 — The Lark Care approach</span><h2>Built around <em>care.</em></h2></div><p className="section-heading-aside">A personal approach to medical supplies, shaped by care for the details.</p></div></Reveal><div className="why-grid"><Reveal><div className="why-card"><span className="why-icon"><HeartPulse size={22} strokeWidth={1.4} /></span><span className="eyebrow">01 / Who we are</span><h3>Indore roots.<br />A wider outlook.</h3><p>Founded in 2000 in Indore, Lark Care supplies medical accessories and equipment for professionals and individuals.</p><Link href="/about" className="text-link">Meet Lark Care <ArrowRight size={14} /></Link></div></Reveal><Reveal delay={.07}><div className="why-card"><span className="why-icon"><PackageCheck size={22} strokeWidth={1.4} /></span><span className="eyebrow">02 / How we work</span><h3>Considered sourcing.<br />Careful checks.</h3><p>Lark Care’s published company information describes sourcing from manufacturers and inspecting products before delivery.</p><Link href="/about" className="text-link">Our approach <ArrowRight size={14} /></Link></div></Reveal><Reveal delay={.14}><div className="why-card why-cta"><span className="why-icon"><ArrowUpRight size={22} strokeWidth={1.4} /></span><span className="eyebrow">03 / Here to help</span><h3>Let’s find<br />what you need.</h3><p>Connect with the Lark Care team about an individual product or a larger procurement list.</p><Link href="/contact" className="text-link">Get in touch <ArrowRight size={14} /></Link></div></Reveal></div></div></section>

    <section className="service-strip"><div className="page-shell service-strip-grid"><div><span className="service-icon"><PackageCheck size={18} /></span><span><strong>Product enquiries</strong><small>Ask about availability and pricing</small></span></div><div><span className="service-icon"><Stethoscope size={18} /></span><span><strong>Individual & business</strong><small>A catalogue for varied needs</small></span></div><div><span className="service-icon"><Globe2 size={18} /></span><span><strong>India & international markets</strong><small>Contact us about your requirements</small></span></div></div></section>

    <section className="home-contact"><div className="page-shell home-contact-inner"><div><span className="eyebrow">Questions, sourcing, or a list to share?</span><h2>We’re here to <em>listen.</em></h2></div><Link href="/contact" className="button-primary">Contact Lark Care <ArrowRight size={16} /></Link></div></section>
  </main>;
}
