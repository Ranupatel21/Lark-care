import Link from "next/link";
import { ArrowRight, Mail, MapPin } from "lucide-react";
import { InfinityBackdrop } from "@/components/storefront/infinity-backdrop";
import { categories } from "@/lib/catalog";
import { BrandLockup } from "@/components/storefront/brand-lockup";

export function SiteFooter() {
  return <footer className="site-footer">
    <svg className="absolute" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="footer-logo-transparency" colorInterpolationFilters="sRGB">
          {/* Preserve RGB and use the brightness of the original artwork for opacity. */}
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  2.4 2.4 2.4 0 -0.24" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
    </svg>
    <InfinityBackdrop variant="dark" /><div className="page-shell footer-inner">
    <div className="footer-cta"><div><h2>Sourcing in volume or for export?</h2><p>Send us your product list and quantities and we’ll come back with a quotation.</p></div><Link href="/wholesale" className="button-light">Request a quote <ArrowRight size={16} /></Link></div>
    <div className="footer-grid"><div className="footer-brand"><div className="footer-logo" style={{ filter: "url(#footer-logo-transparency)" }}><BrandLockup /></div><p>Medical accessories and equipment for healthcare professionals and individuals, supplied from Indore since 2000.</p></div>
      <div className="footer-col"><h3>Explore</h3><Link href="/shop">All products</Link>{categories.map((category) => <Link key={category.slug} href={`/categories/${category.slug}`}>{category.name}</Link>)}</div>
      <div className="footer-col"><h3>Lark Care</h3><Link href="/about">About us</Link><Link href="/wholesale">Request a quote</Link><Link href="/contact">Contact</Link><Link href="/cart">Your cart</Link><Link href="/account">Account</Link></div>
      <div className="footer-col footer-contact"><h3>Get in touch</h3><a href="mailto:info@larkcare.in"><Mail size={15} />info@larkcare.in</a><span><MapPin size={15} />Dawa Bazar, Indore,<br />Madhya Pradesh, India</span><Link href="/contact" className="footer-contact-link">All contact details <ArrowRight size={14} /></Link></div></div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Lark Care</span><span>Prices are listed in INR. Shipping and taxes are confirmed at checkout.</span><Link href="/contact">Enquiries</Link></div></div></footer>;
}
