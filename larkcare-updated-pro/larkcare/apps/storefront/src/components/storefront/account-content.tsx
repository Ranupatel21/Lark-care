"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, auth, type Customer, type OrderView } from "@/lib/api";
import { formatPaise } from "@/lib/format";

export function AccountContent() {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const load = async () => {
    if (!auth.get()) { setReady(true); return; }
    try { setCustomer((await api.me()).customer); setOrders((await api.myOrders()).orders); }
    catch (e) { if ((e as ApiError).status === 401) auth.clear(); }
    setReady(true);
  };
  useEffect(() => { const t = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(t); }, []);

  if (!ready) return <p className="checkout-note" role="status">Loading…</p>;
  if (customer) return <div className="confirm-wrap"><section className="checkout-card"><h2>Hello, {customer.name}</h2><p>{customer.email}</p><button className="button-secondary" onClick={() => { auth.clear(); setCustomer(null); setOrders([]); }}>Sign out</button></section>
    <section className="checkout-card"><h3>Your orders</h3>{orders.length ? orders.map((o) => <div className="summary-row" key={o.orderNumber}><span><Link href={`/order/confirmation?order=${o.orderNumber}`}>{o.orderNumber}</Link> · {o.status.replace("_", " ")}</span><strong>{formatPaise(o.totalPaise)}</strong></div>) : <p>No orders yet. <Link href="/shop">Start shopping</Link></p>}</section></div>;

  return <form className="enquiry-form auth-form" onSubmit={async (e) => {
    e.preventDefault(); setError(null);
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    try {
      const r = mode === "login" ? await api.login({ email: v("email"), password: String(f.get("password")) }) : await api.register({ name: v("name"), email: v("email"), password: String(f.get("password")), phone: v("phone") || undefined });
      auth.set(r.token); await load();
    } catch (err) { setError((err as ApiError).message); }
  }}>
    <div className="form-heading"><h2>{mode === "login" ? "Sign in" : "Create your account"}</h2></div>
    <div className="form-grid">{mode === "register" && <label className="form-full">Full name<input required name="name" autoComplete="name" /></label>}<label className="form-full">Email<input required type="email" name="email" autoComplete="email" /></label>{mode === "register" && <label className="form-full">Phone <span className="field-note">optional</span><input name="phone" type="tel" autoComplete="tel" /></label>}<label className="form-full">Password{mode === "register" && <span className="field-note"> at least 8 characters, with a letter and a number</span>}<input required type="password" name="password" minLength={mode === "register" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label></div>
    {error && <div className="form-preview-notice bad" role="alert">{error}</div>}
    <div className="form-submit-row"><button className="button-primary" type="submit">{mode === "login" ? "Sign in" : "Create account"}</button><button type="button" className="text-link" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>{mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}</button></div>
  </form>;
}
