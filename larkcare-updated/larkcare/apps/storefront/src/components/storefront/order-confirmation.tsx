"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Clock, XCircle } from "lucide-react";
import { api, ApiError, type OrderView } from "@/lib/api";
import { formatPaise } from "@/lib/format";

export function OrderConfirmation() {
  const params = useSearchParams();
  const orderNumber = params.get("order");
  const token = params.get("token") ?? undefined;
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!orderNumber) return;
    let cancelled = false; let tries = 0; let timer: number | undefined;
    // The server is the source of truth: if payment is not yet confirmed, ask it to re-check with Razorpay.
    const tick = async () => {
      try {
        const { order: o } = tries === 0 ? await api.getOrder(orderNumber, token) : await api.syncOrder(orderNumber, token);
        if (cancelled) return;
        setOrder(o);
        if (o.paymentStatus === "pending" && ++tries < 12) timer = window.setTimeout(tick, 4000);
      } catch (e) { if (!cancelled) setError(e as ApiError); }
    };
    void tick();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [orderNumber, token]);

  if (!orderNumber) return <div className="empty-cart"><h2>No order selected.</h2><Link href="/shop" className="button-primary">Continue shopping</Link></div>;
  if (error) return <div className="empty-cart"><h2>We couldn’t load this order.</h2><p>{error.message}</p><Link href="/contact" className="button-secondary">Contact us with order number {orderNumber}</Link></div>;
  if (!order) return <p className="checkout-note" role="status">Loading your order…</p>;

  const paid = order.paymentStatus === "paid";
  const failed = order.paymentStatus === "failed";
  return <div className="confirm-wrap">
    <div className={`confirm-banner ${paid ? "ok" : failed ? "bad" : "wait"}`} role="status">
      {paid ? <CheckCircle2 size={30} /> : failed ? <XCircle size={30} /> : <Clock size={30} />}
      <div><h2>{paid ? "Thank you — your payment is confirmed." : failed ? "Your payment didn’t go through." : "We’re confirming your payment…"}</h2>
        <p>{paid ? "Keep your order number for any enquiry. Our team will contact you about dispatch." : failed ? "No order has been confirmed. You can return to your cart and try again." : "This can take a minute. You don’t need to pay again; this page updates by itself."}</p></div>
    </div>
    <div className="confirm-grid">
      <section className="checkout-card"><h3>Order {order.orderNumber}</h3>
        {order.lines.map((l) => <div className="summary-row" key={l.productSlug}><span>{l.name} × {l.quantity}</span><strong>{formatPaise(l.lineTotalPaise)}</strong></div>)}
        <div className="summary-row"><span>Subtotal</span><strong>{formatPaise(order.subtotalPaise)}</strong></div>
        <div className="summary-row"><span>Shipping</span><strong>{order.shippingPaise ? formatPaise(order.shippingPaise) : "—"}</strong></div>
        {order.taxPaise > 0 && <div className="summary-row"><span>Tax</span><strong>{formatPaise(order.taxPaise)}</strong></div>}
        <div className="summary-total"><span>Total</span><strong>{formatPaise(order.totalPaise)}</strong></div></section>
      <section className="checkout-card"><h3>Delivery to</h3><address>{order.shippingAddress.fullName}<br />{order.shippingAddress.line1}{order.shippingAddress.line2 ? <>, {order.shippingAddress.line2}</> : null}<br />{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}<br />{order.contact.email} · {order.contact.phone}</address></section>
    </div>
    <div className="confirm-actions">{failed ? <Link href="/cart" className="button-primary">Return to cart <ArrowRight size={16} /></Link> : <Link href="/shop" className="button-primary">Continue shopping <ArrowRight size={16} /></Link>}</div>
  </div>;
}
