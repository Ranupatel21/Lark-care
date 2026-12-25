"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Lock } from "lucide-react";
import { api, ApiError, auth, type Address, type Providers, type SavedAddress } from "@/lib/api";
import { formatPaise } from "@/lib/format";
import { useCart } from "@/components/storefront/cart-provider";
import { usePricing } from "@/components/storefront/use-pricing";

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void } } }

const STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];
const blank: Address = { fullName: "", phone: "", line1: "", line2: "", city: "", state: "Madhya Pradesh", postalCode: "", country: "IN" };

function AddressFields({ value, onChange, prefix }: { value: Address; onChange: (a: Address) => void; prefix: string }) {
  const f = (k: keyof Address) => ({ id: `${prefix}-${k}`, value: value[k] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value }) });
  return <div className="form-grid">
    <label>Full name<input required autoComplete="name" {...f("fullName")} /></label>
    <label>Phone<input required type="tel" autoComplete="tel" {...f("phone")} /></label>
    <label className="form-full">Address line 1<input required autoComplete="address-line1" {...f("line1")} /></label>
    <label className="form-full">Address line 2 <span className="field-note">optional</span><input autoComplete="address-line2" {...f("line2")} /></label>
    <label>City<input required autoComplete="address-level2" {...f("city")} /></label>
    <label>State<select required {...f("state")}>{value.state && !STATES.includes(value.state) && <option>{value.state}</option>}{STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
    <label>PIN code<input required inputMode="numeric" maxLength={6} autoComplete="postal-code" {...f("postalCode")} /></label>
    <label>Country<input disabled value="India" readOnly /></label>
  </div>;
}

export function CheckoutContent() {
  const token = useSyncExternalStore(auth.subscribe, auth.get, () => null);
  return <CheckoutForm key={token ?? "guest"} token={token} />;
}

function CheckoutForm({ token }: { token: string | null }) {
  const { lines, clearPurchased, loading: cartLoading, saving: cartSaving, error: cartError } = useCart();
  const router = useRouter();
  const { pricing, error: pricingError } = usePricing(lines);
  const [providers, setProviders] = useState<Providers | null>(null);
  const [providerError, setProviderError] = useState(false);
  const [contact, setContact] = useState({ name: "", email: "", phone: "", company: "", gstin: "" });
  const [shipping, setShipping] = useState<Address>(blank);
  const [billing, setBilling] = useState<Address>(blank);
  const [same, setSame] = useState(true);
  const [scriptReady, setScriptReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [addressBook, setAddressBook] = useState<{ token: string; entries: SavedAddress[] } | null>(null);

  useEffect(() => { api.providers().then(setProviders).catch(() => setProviderError(true)); }, []);
  useEffect(() => {
    if (!token) return;
    let active = true;
    api.addresses().then(({ addresses }) => {
      if (active) setAddressBook({ token, entries: addresses.filter(({ country }) => country === "IN") });
    }).catch(() => { /* Manual address entry is still available. */ });
    return () => { active = false; };
  }, [token]);

  if (cartLoading) return <p className="checkout-note" role="status">Loading your cart…</p>;
  if (!lines.length && cartError) return <p className="checkout-note" role="alert">{cartError} <Link href="/cart">Return to your cart</Link></p>;
  if (!lines.length) return <div className="empty-cart"><span className="eyebrow">Checkout</span><h2>Your cart is empty.</h2><p>Add products with a listed price to check out online.</p><Link href="/shop" className="button-primary">Explore products <ArrowRight size={16} /></Link></div>;

  const canPay = Boolean(providers?.razorpay.enabled) && scriptReady && !busy && !cartSaving && Boolean(pricing) && !pricingError;
  const savedAddresses = addressBook?.token === token ? addressBook.entries : [];

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!canPay) return;
    setMessage(null); setBusy(true);
    const ship = { ...shipping, fullName: shipping.fullName || contact.name, phone: shipping.phone || contact.phone };
    const purchased = lines.map((l) => ({ slug: l.product.slug, quantity: l.quantity }));
    try {
      const o = await api.createPaymentOrder({
        items: purchased,
        contact: { ...contact, company: contact.company || undefined, gstin: contact.gstin || undefined },
        shippingAddress: ship, billingAddress: same ? undefined : billing,
      });
      sessionStorage.setItem(`lark-care-order-${o.orderNumber}`, o.accessToken);
      const goto = () => router.push(`/order/confirmation?order=${encodeURIComponent(o.orderNumber)}&token=${encodeURIComponent(o.accessToken)}`);
      if (!window.Razorpay) throw new ApiError(0, "SCRIPT", "The payment window could not be loaded. Please refresh and try again.");
      const rzp = new window.Razorpay({
        key: o.razorpay.keyId, amount: o.razorpay.amount, currency: o.razorpay.currency, order_id: o.razorpay.orderId,
        name: "Lark Care", description: `Order ${o.orderNumber}`, prefill: o.prefill, theme: { color: "#101a2d" },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          // The browser callback is only a hint: the server verifies the signature and confirms with Razorpay.
          try { const v = await api.verifyPayment(r); if (v.status === "paid") await clearPurchased(purchased); } catch { /* confirmation page re-syncs from the server */ }
          goto();
        },
        modal: { ondismiss: () => { setBusy(false); setMessage("Payment window closed. Your cart is saved; you can try again whenever you’re ready."); } },
      });
      rzp.on("payment.failed", (r) => { setBusy(false); setMessage(r.error?.description ?? "The payment did not go through. You have not been charged for a failed attempt; please try again."); });
      rzp.open();
    } catch (err) {
      setBusy(false);
      const apiErr = err as ApiError;
      setMessage(apiErr.code === "CART_INVALID" ? `Some items can't be bought online: ${(apiErr.details as { message: string }[] | undefined)?.map((d) => d.message).join("; ")}` : apiErr.message ?? "Something went wrong.");
    }
  }

  return <form className="checkout-layout" onSubmit={pay}>
    <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" onReady={() => setScriptReady(true)} />
    <div className="checkout-main">
      {!token && <p className="checkout-note">Checking out as a guest. <Link href="/account">Sign in</Link> to keep your orders in one place.</p>}
      <section className="checkout-card"><h2>Contact details</h2><div className="form-grid">
        <label>Full name<input required autoComplete="name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} /></label>
        <label>Email<input required type="email" autoComplete="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></label>
        <label>Phone<input required type="tel" autoComplete="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></label>
        <label>Organisation <span className="field-note">optional</span><input autoComplete="organization" value={contact.company} onChange={(e) => setContact({ ...contact, company: e.target.value })} /></label>
        <label className="form-full">GSTIN <span className="field-note">optional, for business invoices</span><input maxLength={15} value={contact.gstin} onChange={(e) => setContact({ ...contact, gstin: e.target.value.toUpperCase() })} /></label></div></section>
      <section className="checkout-card"><h2>Shipping address</h2>
        {!!savedAddresses.length && <div className="form-grid checkout-saved-address"><label className="form-full">Use a saved address
          <select value="" onChange={(event) => {
            const address = savedAddresses.find(({ _id }) => _id === event.target.value);
            if (address) {
              const { fullName, phone, line1, line2, city, state, postalCode, country } = address;
              setShipping({ fullName, phone, line1, line2, city, state, postalCode, country });
            }
          }}>
            <option value="">Choose an address</option>
            {savedAddresses.map((address) => <option key={address._id} value={address._id}>{address.label || address.fullName} · {address.line1}{address.isDefaultShipping ? " (default)" : ""}</option>)}
          </select>
        </label></div>}
        <AddressFields prefix="ship" value={shipping} onChange={setShipping} />
      </section>
      <section className="checkout-card"><h2>Billing address</h2><label className="check-row"><input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} /> Same as shipping address</label>{!same && <AddressFields prefix="bill" value={billing} onChange={setBilling} />}</section>
      <section className="checkout-card"><h2>Payment</h2>
        <label className={`pay-option ${providers?.razorpay.enabled ? "is-on" : "is-off"}`}><input type="radio" checked readOnly /><span><strong>UPI, cards, netbanking &amp; wallets</strong><small>Processed securely by Razorpay{providers?.razorpay.mode === "test" ? " — TEST MODE: no real money is charged" : ""}. We never see or store your card details.</small></span></label>
        <label className="pay-option is-off"><input type="radio" disabled /><span><strong>International payment</strong><small>{providers?.international.message ?? "Not available. Please request a quotation for export orders."} <Link href="/wholesale">Request a quote</Link></small></span></label>
        {providerError && <p className="notice-warn" role="alert">The payment service can’t be reached right now. Please try again shortly.</p>}
        {providers && !providers.razorpay.enabled && <p className="notice-warn" role="alert">Online payment is not enabled on this store yet.</p>}
      </section>
    </div>
    <aside className="cart-summary checkout-summary"><h2>Order <em>summary.</em></h2>
      {pricing?.lines.map((l) => <div className="summary-row" key={l.productSlug}><span>{l.name} × {l.quantity}</span><strong>{formatPaise(l.lineTotalPaise)}</strong></div>)}
      {pricing && <><div className="summary-row"><span>Subtotal</span><strong>{formatPaise(pricing.subtotalPaise)}</strong></div>
        <div className="summary-row"><span>Shipping</span><strong>{pricing.shippingConfigured ? (pricing.shippingPaise ? formatPaise(pricing.shippingPaise) : "Free") : "Confirmed at dispatch"}</strong></div>
        {pricing.taxConfigured && <div className="summary-row"><span>Tax</span><strong>{formatPaise(pricing.taxPaise)}</strong></div>}
        <div className="summary-total"><span>Total</span><strong>{formatPaise(pricing.totalPaise)}</strong></div></>}
      {pricingError && <p className="notice-warn" role="alert"><AlertCircle size={14} /> {pricingError.code === "NETWORK" ? pricingError.message : (pricingError.details as { message: string }[] | undefined)?.map((d) => d.message).join("; ") ?? pricingError.message}</p>}
      {message && <p className="notice-warn" role="alert">{message}</p>}
      <button className="button-primary" type="submit" disabled={!canPay}><Lock size={15} /> {busy ? "Opening secure payment…" : pricing ? `Pay ${formatPaise(pricing.totalPaise)}` : "Pay"}</button>
      <small>The amount is calculated by our server from current catalogue prices. <Link href="/cart">Edit cart</Link></small>
    </aside>
  </form>;
}
