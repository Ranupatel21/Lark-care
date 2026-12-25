"use client";

import Link from "next/link";
import { useState } from "react";
import { adminApi, addressLine, enquiryOptions, fulfillmentOptions, storefrontUrl, type AdminCustomer, type AdminEnquiry, type AdminOrder, type EnquiryStatus, type Fulfillment } from "./admin-api";
import { formatPaise } from "@/lib/format";

export const statusLabel = (value: string) => value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
const formatDate = (value?: string) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(value)) : "—";

export function OrderRecord({ order, onSaved }: { order: AdminOrder; onSaved: () => void }) {
  const [status, setStatus] = useState<Fulfillment>(order.fulfillmentStatus ?? "unfulfilled");
  const [tracking, setTracking] = useState(order.trackingNumber ?? "");
  const [note, setNote] = useState(order.adminNote ?? "");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const paid = order.paymentStatus === "paid";

  return <details className="admin-record">
    <summary><div><strong>{order.orderNumber}</strong><small>{order.contact?.name} · {formatDate(order.createdAt)}</small></div><span className="admin-pill">{statusLabel(order.status)}</span><strong>{formatPaise(order.totalPaise)}</strong></summary>
    <div className="admin-record-body">
      <div className="admin-fields">
        <div><h3>Customer</h3><p>{order.contact.name}</p><p>{order.contact.email} · {order.contact.phone}</p>{order.contact.company && <p>{order.contact.company}</p>}{order.contact.gstin && <p>GSTIN {order.contact.gstin}</p>}</div>
        <div><h3>Shipping</h3><p>{order.shippingAddress.fullName}</p><p>{addressLine(order.shippingAddress)}</p><p>{order.shippingAddress.phone}</p></div>
        <div><h3>Billing</h3><p>{order.billingAddress.fullName}</p><p>{addressLine(order.billingAddress)}</p></div>
        <div><h3>Payment</h3><p>{statusLabel(order.paymentStatus)}</p>{order.paidAt && <p>{formatDate(order.paidAt)}</p>}</div>
      </div>
      <ul className="admin-line-items">{order.lines.map((line) => <li key={line.productSlug}><Link href={storefrontUrl(`/products/${line.productSlug}`)}>{line.name} × {line.quantity}</Link><strong>{formatPaise(line.lineTotalPaise)}</strong></li>)}</ul>
      <p className="admin-muted">Subtotal {formatPaise(order.subtotalPaise)} · Shipping {formatPaise(order.shippingPaise)} · Tax {formatPaise(order.taxPaise)}</p>
      <form onSubmit={async (event) => {
        event.preventDefault(); setBusy(true); setFeedback(""); setError(false);
        try {
          await adminApi.saveOrder(order.orderNumber, { fulfillmentStatus: status, trackingNumber: tracking, adminNote: note });
          setFeedback("Order updated.");
          onSaved();
        } catch (error) {
          setError(true);
          setFeedback(error instanceof Error ? error.message : "Could not update the order.");
        } finally { setBusy(false); }
      }} className="admin-record-form">
        <div className="admin-fields">
          <label>Fulfillment<select value={status} onChange={(event) => setStatus(event.target.value as Fulfillment)}>{fulfillmentOptions.map((option) => <option key={option} disabled={!paid && option !== "unfulfilled"} value={option}>{statusLabel(option)}</option>)}</select></label>
          <label>Tracking number<input value={tracking} maxLength={120} onChange={(event) => setTracking(event.target.value)} /></label>
          <label className="admin-full">Internal note<textarea value={note} rows={2} maxLength={2000} onChange={(event) => setNote(event.target.value)} /></label>
        </div>
        <div className="admin-actions"><button className="admin-button admin-primary" disabled={busy}>{busy ? "Saving…" : "Save order"}</button>{feedback && <span className={error ? "admin-error" : "admin-success"} role={error ? "alert" : "status"}>{feedback}</span>}</div>
      </form>
    </div>
  </details>;
}

export function CustomerRecord({ customer, onOrders }: { customer: AdminCustomer; onOrders: (email: string) => void }) {
  return <details className="admin-record">
    <summary><div><strong>{customer.name}</strong><small>{customer.email}</small></div><span>{formatDate(customer.createdAt)}</span><span className="admin-pill">{customer.orderCount} {customer.orderCount === 1 ? "order" : "orders"}</span></summary>
    <div className="admin-record-body">
      <p>{customer.phone || "No phone provided"}{customer.company ? ` · ${customer.company}` : ""}</p>
      <h3>Saved addresses</h3>
      {customer.addresses.length ? customer.addresses.map((address) => <p key={address._id}>{address.fullName} · {addressLine(address)} · {address.phone}</p>) : <p>No saved addresses.</p>}
      <button className="admin-button" type="button" onClick={() => onOrders(customer.email)}>View orders</button>
    </div>
  </details>;
}

export function EnquiryRecord({ enquiry, onSaved }: { enquiry: AdminEnquiry; onSaved: () => void }) {
  const [status, setStatus] = useState(enquiry.status);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  return <details className="admin-record">
    <summary><div><strong>{enquiry.contact.name}</strong><small>{enquiry.reference} · {formatDate(enquiry.createdAt)}</small></div><span>{enquiry.type === "rfq" ? "Quote request" : "Contact message"}</span><span className="admin-pill">{statusLabel(status)}</span></summary>
    <div className="admin-record-body">
      <p><a href={`mailto:${enquiry.contact.email}`}>{enquiry.contact.email}</a>{enquiry.contact.phone ? ` · ${enquiry.contact.phone}` : ""}</p>
      {(enquiry.contact.company || enquiry.contact.country) && <p>{[enquiry.contact.company, enquiry.contact.country].filter(Boolean).join(" · ")}</p>}
      {enquiry.message && <p className="admin-message">{enquiry.message}</p>}
      {enquiry.items.length > 0 && <ul className="admin-line-items">{enquiry.items.map((item, index) => <li key={`${item.productSlug}-${index}`}><Link href={storefrontUrl(`/products/${item.productSlug}`)}>{item.name}</Link><strong>× {item.quantity}</strong></li>)}</ul>}
      <form className="admin-record-form" onSubmit={async (event) => {
        event.preventDefault(); setBusy(true); setFeedback(""); setError(false);
        try { await adminApi.saveEnquiry(enquiry.reference, status); setFeedback("Enquiry updated."); onSaved(); }
        catch (error) { setError(true); setFeedback(error instanceof Error ? error.message : "Could not update the enquiry."); }
        finally { setBusy(false); }
      }}>
        <div className="admin-actions"><label>Enquiry status<select value={status} onChange={(event) => setStatus(event.target.value as EnquiryStatus)}>{enquiryOptions.map((option) => <option key={option} value={option}>{statusLabel(option)}</option>)}</select></label><button className="admin-button admin-primary" disabled={busy}>{busy ? "Saving…" : "Save enquiry"}</button>{feedback && <span className={error ? "admin-error" : "admin-success"} role={error ? "alert" : "status"}>{feedback}</span>}</div>
      </form>
    </div>
  </details>;
}
