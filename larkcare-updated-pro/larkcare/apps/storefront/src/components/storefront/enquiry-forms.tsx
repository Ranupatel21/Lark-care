"use client";

import { useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { Product } from "@/lib/catalog";
import { useCart } from "@/components/storefront/cart-provider";

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "done"; reference: string } | { kind: "error"; message: string };

function useSubmit() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const run = async (fn: () => Promise<{ reference: string }>, onDone?: () => void) => {
    setStatus({ kind: "busy" });
    try { const r = await fn(); setStatus({ kind: "done", reference: r.reference }); onDone?.(); }
    catch (e) {
      const err = e as ApiError;
      const detail = Array.isArray(err.details) ? (err.details as { message?: string }[]).map((d) => d.message).filter(Boolean).join("; ") : "";
      setStatus({ kind: "error", message: detail ? `${err.message}: ${detail}` : err.message });
    }
  };
  return { status, run };
}

const Result = ({ status, what }: { status: Status; what: string }) => status.kind === "done"
  ? <div className="form-preview-notice ok" role="status"><Check size={17} /><span><strong>{what} sent.</strong> Your reference is <b>{status.reference}</b>. Our team will reply by email.</span></div>
  : status.kind === "error" ? <div className="form-preview-notice bad" role="alert"><X size={17} /><span>{status.message}</span></div> : null;

export function WholesaleEnquiryForm({ featuredProduct }: { featuredProduct?: Product }) {
  const { quote, removeQuote, clearQuote } = useCart();
  const { status, run } = useSubmit();
  const [preselected, setPreselected] = useState(featuredProduct);
  const rows = quote.length ? quote.map((l) => ({ slug: l.product.slug, name: l.product.name, quantity: l.quantity, inList: true })) : preselected ? [{ slug: preselected.slug, name: preselected.name, quantity: preselected.moq ?? 1, inList: false }] : [];
  return <form className="enquiry-form" onSubmit={(e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    void run(() => api.submitRfq({ type: "rfq", contact: { name: v("name"), email: v("email"), company: v("company") || undefined, phone: v("phone") || undefined, country: v("country") || undefined }, items: rows.map((r) => ({ slug: r.slug, quantity: r.quantity })), message: v("message") }), () => { clearQuote(); setPreselected(undefined); });
  }}>
    <div className="form-heading"><span className="eyebrow">Request for quotation</span><h2>Tell us what you <em>need.</em></h2><p>Share products and quantities. We’ll confirm availability, pricing and delivery. Quote-only products are handled here.</p></div>
    <div className="form-grid"><label>Full name<input required name="name" autoComplete="name" /></label><label>Work email<input required name="email" type="email" autoComplete="email" /></label><label>Organisation<input name="company" autoComplete="organization" /></label><label>Phone <span className="field-note">optional</span><input name="phone" type="tel" autoComplete="tel" placeholder="Include country code" /></label><label className="form-full">Destination country <span className="field-note">optional</span><input name="country" autoComplete="country-name" /></label></div>
    <div className="enquiry-products"><div className="enquiry-products-head"><span>Products</span><span>{rows.length} selected</span></div>
      {rows.map((r) => <div className="enquiry-product-row" key={r.slug}><div><strong>{r.name}</strong><small>Quantity: {r.quantity.toLocaleString("en-IN")}</small></div>{r.inList ? <button type="button" aria-label={`Remove ${r.name}`} onClick={() => removeQuote(r.slug)}><X size={15} /></button> : <button type="button" aria-label={`Remove ${r.name}`} onClick={() => setPreselected(undefined)}><X size={15} /></button>}</div>)}
      {!rows.length && <p className="no-products">No products selected. Use “Add to quote” on any product, or describe your needs below.</p>}</div>
    <label className="form-full">Your requirements<textarea name="message" rows={4} placeholder="Quantities, destination, delivery timeline…" /></label>
    <div className="form-submit-row"><button type="submit" className="button-primary" disabled={status.kind === "busy"}>{status.kind === "busy" ? "Sending…" : "Send quote request"} <ArrowRight size={16} /></button></div>
    <Result status={status} what="Quote request" />
  </form>;
}

export function ContactForm() {
  const { status, run } = useSubmit();
  return <form className="enquiry-form contact-form" onSubmit={(e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    void run(() => api.submitRfq({ type: "contact", contact: { name: v("name"), email: v("email"), phone: v("phone") || undefined }, items: [], message: `[${v("topic")}] ${v("message")}` }));
  }}>
    <div className="form-grid"><label>Your name<input required name="name" autoComplete="name" /></label><label>Email address<input required name="email" type="email" autoComplete="email" /></label><label>Phone <span className="field-note">optional</span><input name="phone" type="tel" autoComplete="tel" /></label><label>What can we help with?<select name="topic" defaultValue="product"><option value="product">Product enquiry</option><option value="business">Business / wholesale</option><option value="order">An existing order</option><option value="other">Something else</option></select></label></div>
    <label className="form-full">Your message<textarea name="message" rows={5} required /></label>
    <div className="form-submit-row"><button className="button-primary" type="submit" disabled={status.kind === "busy"}>{status.kind === "busy" ? "Sending…" : "Send message"} <ArrowRight size={16} /></button></div>
    <Result status={status} what="Message" />
  </form>;
}
