import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Mail, MapPin } from "lucide-react";
import { InfinityBackdrop } from "@/components/storefront/infinity-backdrop";

export function SiteFooter() {
  return <footer className="site-footer"><InfinityBackdrop variant="dark" /><div className="page-shell footer-inner">
    <div className="footer-cta"><div><h2>Sourcing in volume or for export?</h2><p>Send us your product list and quantities and we’ll come back with a quotation.</p></div><Link href="/wholesale" className="button-light">Request a quote <ArrowRight size={16} /></Link></div>
    <div className="footer-grid"><div className="footer-brand"><Link href="/" className="brand-lockup" aria-label="Lark Care home"><Image unoptimized className="brand-logo" src="/lark-care-official-logo.jpeg" alt="Lark Care India — Care that puts life first" width={96} height={96} /></Link><p>Medical accessories and equipment for healthcare professionals and individuals, supplied from Indore since 2000.</p></div>
      <div className="footer-col"><h3>Explore</h3><Link href="/shop">All products</Link><Link href="/categories/infusion-therapy">Infusion therapy</Link><Link href="/categories/anesthesia-respiratory-care">Anesthesia &amp; respiratory</Link><Link href="/categories/urology-nephrology">Urology &amp; nephrology</Link><Link href="/categories/rapid-diagnostic">Rapid diagnostic</Link></div>
      <div className="footer-col"><h3>Lark Care</h3><Link href="/about">About us</Link><Link href="/wholesale">Request a quote</Link><Link href="/contact">Contact</Link><Link href="/cart">Your cart</Link><Link href="/account">Account</Link></div>
      <div className="footer-col footer-contact"><h3>Get in touch</h3><a href="mailto:info@larkcare.in"><Mail size={15} />info@larkcare.in</a><span><MapPin size={15} />Dawa Bazar, Indore,<br />Madhya Pradesh, India</span><Link href="/contact" className="footer-contact-link">All contact details <ArrowRight size={14} /></Link></div></div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Lark Care</span><span>Prices are listed in INR. Shipping and taxes are confirmed at checkout.</span><Link href="/contact">Enquiries</Link></div></div></footer>;
}
