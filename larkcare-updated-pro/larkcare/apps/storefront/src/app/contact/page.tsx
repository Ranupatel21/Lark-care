import type { Metadata } from "next";
import { ArrowUpRight, Mail, MapPin } from "lucide-react";
import Link from "next/link";
import { PageIntro } from "@/components/storefront/page-intro";
import { ContactForm } from "@/components/storefront/enquiry-forms";

export const metadata: Metadata = { title: "Contact Lark Care | Lark Care", description: "Contact Lark Care in Indore for product and business enquiries." };
export default function ContactPage() {
  return <main><PageIntro eyebrow="We’re easy to reach" title="Let’s talk" italic="care." description="Questions about a product, a business requirement, or something else? Get in touch with Lark Care." /><section className="contact-layout page-shell"><div className="contact-aside"><span className="eyebrow">Contact Lark Care</span><h2>Start a<br /><em>conversation.</em></h2><p>Reach out to the team with a product or business enquiry. Send us a message and we’ll reply by email.</p><div className="contact-method"><span><Mail size={18} /></span><div><small>Email</small><a href="mailto:info@larkcare.in">info@larkcare.in <ArrowUpRight size={14} /></a></div></div><div className="contact-method"><span><MapPin size={18} /></span><div><small>Location</small><p>Dawa Bazar, Indore<br />Madhya Pradesh, India</p></div></div><div className="contact-business-cta"><span className="eyebrow">Looking for larger quantities?</span><p>Share your product list and estimated needs with our business team.</p><Link href="/wholesale">Wholesale & RFQ <ArrowUpRight size={14} /></Link></div></div><div className="contact-form-panel"><ContactForm /></div></section></main>;
}
