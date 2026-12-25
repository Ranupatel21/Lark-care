"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, LogOut, Package, ShoppingBag, UserRound } from "lucide-react";
import { OrderHistory, AddressBook } from "@/components/storefront/account-details";
import { api, ApiError, auth, type Customer } from "@/lib/api";

export function AccountContent() {
  const token = useSyncExternalStore(auth.subscribe, auth.get, () => undefined);
  if (token === undefined) return <p className="checkout-note" role="status">Loading your account…</p>;
  return token ? <AccountDashboard key={token} token={token} /> : <SignIn />;
}

function AccountDashboard({ token }: { token: string }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    api.me().then(({ customer }) => {
      if (active) setCustomer(customer);
    }).catch((error: ApiError) => {
      if (!active) return;
      if (error.status === 401 && auth.get() === token) auth.clear();
      else setError(error.message);
    });
    return () => { active = false; };
  }, [token, attempt]);

  if (error) return <div className="checkout-card account-access-error">
    <p role="alert">{error}</p>
    <button className="button-secondary" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>Try again</button>
    <button className="text-link" onClick={auth.clear}>Sign out</button>
  </div>;
  if (!customer) return <p className="checkout-note" role="status">Loading your account…</p>;

  return <div className="account-dashboard">
    <aside className="checkout-card account-profile">
      <span className="account-icon"><UserRound size={22} /></span>
      <h2>{customer.name}</h2>
      <p>{customer.email}</p>
      {customer.phone && <p>{customer.phone}</p>}
      {customer.company && <p>{customer.company}</p>}
      <div className="account-profile-actions">
        <Link href="/cart" className="button-secondary"><ShoppingBag size={16} /> View cart</Link>
        <button className="text-link" onClick={auth.clear}><LogOut size={16} /> Sign out</button>
      </div>
    </aside>
    <div className="account-sections">
      <OrderHistory />
      <AddressBook />
    </div>
  </div>;
}

function SignIn() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const registering = mode === "register";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const value = (field: string) => String(form.get(field) ?? "").trim();
    const credentials = { email: value("email"), password: String(form.get("password") ?? "") };
    setError(null);
    setBusy(true);
    try {
      const result = registering
        ? await api.register({ ...credentials, name: value("name"), phone: value("phone") || undefined })
        : await api.login(credentials);
      auth.set(result.token);
    } catch (error) {
      const firstIssue = error instanceof ApiError && error.code === "VALIDATION_ERROR"
        ? (error.details as { message: string }[] | undefined)?.[0]?.message : undefined;
      setError(firstIssue ?? (error instanceof Error ? error.message : "Please try again."));
    } finally { setBusy(false); }
  }

  return <div className="account-access">
    <form className="enquiry-form auth-form" onSubmit={submit}>
      <div className="form-heading"><h2>{registering ? "Create your account" : "Sign in"}</h2></div>
      <div className="form-grid">
        {registering && <label className="form-full">Full name<input required name="name" minLength={2} maxLength={100} autoComplete="name" /></label>}
        <label className="form-full">Email<input required type="email" name="email" autoComplete="username" /></label>
        {registering && <label className="form-full">Phone <span className="field-note">optional</span><input name="phone" type="tel" autoComplete="tel" /></label>}
        <label className="form-full">Password
          {registering && <span className="field-note">At least 8 characters, including a letter and a number</span>}
          <input required name="password" type="password" minLength={registering ? 8 : undefined} maxLength={100} autoComplete={registering ? "new-password" : "current-password"} />
        </label>
      </div>
      {error && <div className="form-preview-notice bad" role="alert">{error}</div>}
      <div className="form-submit-row">
        <button className="button-primary" disabled={busy} type="submit">{busy ? "Please wait…" : registering ? "Create account" : "Sign in"} <ArrowRight size={16} /></button>
        <button type="button" className="text-link" disabled={busy} onClick={() => { setMode(registering ? "login" : "register"); setError(null); }}>
          {registering ? "Have an account? Sign in" : "New here? Create an account"}
        </button>
      </div>
    </form>
    <aside className="account-perks">
      <Package size={26} strokeWidth={1.5} />
      <h2>Manage your orders</h2>
      <p>See your order history, save delivery addresses and pick up your cart on another device.</p>
      <Link href="/shop" className="text-link">Browse products <ArrowRight size={15} /></Link>
    </aside>
  </div>;
}
