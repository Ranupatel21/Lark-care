"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, MapPin, Package, Plus } from "lucide-react";
import { api, ApiError, type AddressInput, type OrderView, type SavedAddress } from "@/lib/api";
import { formatPaise } from "@/lib/format";
import { fulfillmentLabel } from "@/lib/order-status";

const orderStatus: Record<OrderView["status"], string> = {
  pending_payment: "Awaiting payment", paid: "Paid", payment_failed: "Payment failed", cancelled: "Cancelled",
};

export function OrderHistory() {
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.myOrders().then(({ orders }) => { if (active) setOrders(orders); })
      .catch((error: ApiError) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [attempt]);

  return <section className="checkout-card">
    <h2 className="account-section-title"><Package size={20} /> Order history</h2>
    {error ? <div role="alert"><p>{error}</p><button className="text-link" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>Try again</button></div>
      : !orders ? <p role="status">Loading orders…</p>
      : !orders.length ? <div className="account-section-empty"><p>No orders yet.</p><Link href="/shop" className="text-link">Explore products <ArrowUpRight size={14} /></Link></div>
      : <ul className="account-orders">{orders.map((order) => <li key={order.orderNumber}>
        <div><Link href={`/order/confirmation?order=${encodeURIComponent(order.orderNumber)}`}>{order.orderNumber} <ArrowUpRight size={14} /></Link>
          {order.createdAt && <time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</time>}</div>
        <div className="account-order-status">
          <span>{orderStatus[order.status]}</span>
          {order.fulfillmentStatus && order.fulfillmentStatus !== "unfulfilled" && (
            <span className="account-fulfillment" data-status={order.fulfillmentStatus}>{fulfillmentLabel[order.fulfillmentStatus]}</span>
          )}
        </div>
        <strong>{formatPaise(order.totalPaise)}</strong>
      </li>)}</ul>}
  </section>;
}

const newAddress: AddressInput = {
  label: "", fullName: "", phone: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: "IN",
};

export function AddressBook() {
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null);
  const [draft, setDraft] = useState<AddressInput | SavedAddress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.addresses().then(({ addresses }) => { if (active) setAddresses(addresses); })
      .catch((error: ApiError) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [attempt]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { address } = await api.saveAddress(draft, "_id" in draft ? draft._id : undefined);
      setAddresses((previous) => {
        const list = previous ?? [];
        const others = address.isDefaultShipping ? list.map((item) => ({ ...item, isDefaultShipping: false })) : list;
        return list.some(({ _id }) => _id === address._id)
          ? others.map((item) => item._id === address._id ? address : item) : [...others, address];
      });
      setDraft(null);
    } catch (error) {
      const issues = error instanceof ApiError && error.code === "VALIDATION_ERROR"
        ? (error.details as { message: string }[] | undefined)?.map(({ message }) => message).join(". ") : null;
      setError(issues || (error instanceof Error ? error.message : "Could not save the address."));
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api.removeAddress(id);
      setAddresses((previous) => previous?.filter((address) => address._id !== id) ?? []);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not remove the address.");
    } finally { setBusy(false); }
  }

  const field = (name: keyof AddressInput) => ({
    value: String(draft?.[name] ?? ""),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setDraft((current) => current ? { ...current, [name]: value } : null);
    },
  });

  return <section className="checkout-card">
    <div className="account-section-header"><h2 className="account-section-title"><MapPin size={20} /> Saved addresses</h2>
      {addresses && !draft && <button className="button-secondary" disabled={busy} onClick={() => { setDraft(newAddress); setError(null); }}><Plus size={16} /> Add address</button>}
    </div>
    {error && <p className="notice-warn" role="alert">{error}</p>}
    {!addresses && (error
      ? <button className="text-link" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>Try again</button>
      : <p role="status">Loading addresses…</p>)}
    {addresses?.length === 0 && !draft && <p>No saved addresses yet.</p>}
    {!!addresses?.length && <ul className="account-addresses">{addresses.map((address) => <li key={address._id}>
      <strong>{address.label || address.fullName}</strong>
      {address.isDefaultShipping && <span className="account-address-default">Default shipping</span>}
      {address.label && <p>{address.fullName}</p>}
      <p>{[address.line1, address.line2, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(", ")}</p>
      <p>{address.phone}</p>
      <div className="account-address-actions"><button className="text-link" disabled={busy} onClick={() => { setDraft(address); setError(null); }}>Edit</button><button className="text-link" disabled={busy || Boolean(draft)} onClick={() => void remove(address._id)}>Remove</button></div>
    </li>)}</ul>}
    {draft && <form className="account-address-form" onSubmit={save}>
      <h3>{"_id" in draft ? "Edit address" : "Add a delivery address"}</h3>
      <div className="form-grid">
        <label>Label <span className="field-note">optional</span><input maxLength={40} placeholder="Home or office" {...field("label")} /></label>
        <label>Full name<input required minLength={2} maxLength={100} autoComplete="shipping name" {...field("fullName")} /></label>
        <label>Phone<input required type="tel" autoComplete="shipping tel" {...field("phone")} /></label>
        <label>Country code<input required minLength={2} maxLength={2} autoComplete="shipping country" {...field("country")} /></label>
        <label className="form-full">Address line 1<input required minLength={3} maxLength={200} autoComplete="shipping address-line1" {...field("line1")} /></label>
        <label className="form-full">Address line 2 <span className="field-note">optional</span><input maxLength={200} autoComplete="shipping address-line2" {...field("line2")} /></label>
        <label>City<input required minLength={2} maxLength={80} autoComplete="shipping address-level2" {...field("city")} /></label>
        <label>State<input required minLength={2} maxLength={80} autoComplete="shipping address-level1" {...field("state")} /></label>
        <label>Postal code<input required minLength={3} maxLength={12} autoComplete="shipping postal-code" {...field("postalCode")} /></label>
      </div>
      <label className="check-row"><input type="checkbox" checked={draft.isDefaultShipping ?? false} onChange={(event) => {
        const checked = event.target.checked;
        setDraft((current) => current ? { ...current, isDefaultShipping: checked } : null);
      }} /> Use as default shipping address</label>
      <div className="form-submit-row"><button className="button-primary" disabled={busy}>{busy ? "Saving…" : "Save address"}</button><button type="button" className="text-link" disabled={busy} onClick={() => { setDraft(null); setError(null); }}>Cancel</button></div>
    </form>}
  </section>;
}
