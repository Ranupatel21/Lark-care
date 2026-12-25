"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Boxes, ChevronLeft, ChevronRight, ClipboardList, Inbox, Plus, Search, Users } from "lucide-react";
import { ADMIN_SESSION_ENDED, adminApi, adminImageUrl, enquiryOptions, storefrontUrl, type AdminCustomer, type AdminEnquiry, type AdminOrder, type AdminPage, type AdminProduct, type AdminRecord, type AdminSection, type Overview } from "./admin-api";
import type { ApiError } from "@/lib/api";
import { categories, getProduct } from "@/lib/catalog";
import { formatINR } from "@/lib/format";
import { AdminProductForm } from "./admin-product-form";
import { CustomerRecord, EnquiryRecord, OrderRecord, statusLabel } from "./admin-records";

const sections = [
  { id: "products", title: "Products", icon: Boxes },
  { id: "orders", title: "Orders", icon: ClipboardList },
  { id: "customers", title: "Customers", icon: Users },
  { id: "enquiries", title: "Enquiries", icon: Inbox },
] as const;

export function AdminPanel() {
  const [showDashboard, setShowDashboard] = useState(true);
  useEffect(() => {
    const showLogin = () => setShowDashboard(false);
    window.addEventListener(ADMIN_SESSION_ENDED, showLogin);
    return () => window.removeEventListener(ADMIN_SESSION_ENDED, showLogin);
  }, []);
  return showDashboard ? <Dashboard onSignedOut={() => setShowDashboard(false)} /> : <AdminLogin onSignedIn={() => setShowDashboard(true)} />;
}

function AdminLogin({ onSignedIn }: { onSignedIn: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div className="page-shell admin-access">
    <form className="admin-card admin-auth" onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      setBusy(true); setError("");
      try {
        await adminApi.login(String(fields.get("email")), String(fields.get("password")));
        onSignedIn();
      } catch (error) { setError(error instanceof Error ? error.message : "Could not sign in."); }
      finally { setBusy(false); }
    }}>
      <h1>Admin sign in</h1>
      <label>Admin email<input type="email" autoComplete="username" name="email" required /></label>
      <label>Admin password<input type="password" autoComplete="current-password" name="password" maxLength={100} required /></label>
      {error && <p className="admin-error" role="alert">{error}</p>}
      <button className="admin-button admin-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in to admin"}</button>
    </form>
  </div>;
}

function Dashboard({ onSignedOut }: { onSignedOut: () => void }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [access, setAccess] = useState<{ message: string; forbidden: boolean } | null>(null);
  const [section, setSection] = useState<AdminSection>("products");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<AdminPage<AdminRecord> | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [statsRefresh, setStatsRefresh] = useState(0);
  const [editor, setEditor] = useState<AdminProduct | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const ready = overview !== null && !access;

  useEffect(() => {
    let active = true;
    adminApi.overview().then((data) => { if (active) setOverview(data); }).catch((error: ApiError) => {
      if (!active) return;
      setAccess({ message: error.message, forbidden: error.status === 403 });
    });
    return () => { active = false; };
  }, [statsRefresh]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    if (status) params.set(section === "products" ? "visibility" : "status", status);
    adminApi.list(section, params).then((data) => { if (active) setResult(data); }).catch((error: ApiError) => {
      if (!active) return;
      if (error.status === 403) setAccess({ message: error.message, forbidden: true });
      else setError(error.message);
    });
    return () => { active = false; };
  }, [ready, section, page, query, category, status, refresh]);

  function navigate(next: AdminSection, term = "") {
    if (next === section && term === query && !category && !status && page === 1) {
      setEditor(null);
      return;
    }
    setSection(next); setSearch(term); setQuery(term); setCategory(""); setStatus(""); setPage(1);
    setResult(null); setError(""); setEditor(null); setNotice("");
  }
  function reloadList() {
    setResult(null); setError(""); setRefresh((current) => current + 1);
  }
  const refreshStats = () => setStatsRefresh((current) => current + 1);

  if (access) return <div className="page-shell admin-access"><h1>Store admin</h1><p role="alert">{access.message}</p>
    {access.forbidden ? <Link className="admin-button" href={storefrontUrl("/")}>Back to storefront</Link> : <button className="admin-button" onClick={() => { setAccess(null); refreshStats(); }}>Try again</button>}</div>;
  if (!overview) return <div className="page-shell admin-access"><p role="status">Loading store admin…</p></div>;
  const current = sections.find(({ id }) => id === section)!;
  const orderStatuses = ["pending_payment", "paid", "payment_failed", "cancelled"];
  const filters = section === "products" ? ["active", "hidden"] : section === "orders" ? orderStatuses : enquiryOptions;
  const stats = [
    { title: "Products", value: overview.products, detail: `${overview.activeProducts} visible`, section: "products", icon: Boxes },
    { title: "Orders", value: overview.orders, detail: `${overview.paidOrders} paid`, section: "orders", icon: ClipboardList },
    { title: "Customers", value: overview.customers, detail: "Registered accounts", section: "customers", icon: Users },
    { title: "Open enquiries", value: overview.openEnquiries, detail: "New or in review", section: "enquiries", icon: Inbox },
  ] as const;

  return <div className="page-shell admin-shell">
    <div className="admin-heading"><div><h1>Store admin</h1><p>Manage the Lark Care catalogue and customer activity.</p></div><div className="admin-heading-actions">
      <Link className="admin-button" href={storefrontUrl("/shop")}>View storefront <ArrowUpRight size={16} /></Link>
      <button className="admin-button" disabled={signingOut} onClick={async () => {
        setSigningOut(true);
        try { await adminApi.logout(); onSignedOut(); }
        catch (error) { setAccess({ message: error instanceof Error ? error.message : "Could not sign out.", forbidden: false }); }
        finally { setSigningOut(false); }
      }}>Sign out of admin</button>
    </div></div>
    <div className="admin-stats">{stats.map(({ title, value, detail, section, icon: Icon }) => <button key={section} type="button" className="admin-stat" onClick={() => navigate(section)}>
      <span><Icon size={17} /> {title}</span><strong>{value.toLocaleString("en-IN")}</strong><small>{detail}</small>
    </button>)}</div>
    <nav className="admin-tabs" aria-label="Admin sections">{sections.map(({ id, title, icon: Icon }) => <button key={id} type="button" aria-current={id === section ? "page" : undefined} onClick={() => navigate(id)}><Icon size={16} /> {title}</button>)}</nav>

    {editor !== null && <AdminProductForm key={editor === "new" ? "new" : editor.slug} product={editor === "new" ? null : editor} onCancel={() => setEditor(null)} onSaved={(item) => {
      setNotice(`${item.name} saved.`); setEditor(null); reloadList(); refreshStats();
    }} />}
    <section className="admin-card admin-list">
      <div className="admin-bar"><h2>{current.title}</h2>{section === "products" && <button className="admin-button admin-primary" type="button" onClick={() => { setEditor("new"); setNotice(""); }}><Plus size={16} /> Add product</button>}</div>
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <div className="admin-filters">
        <form onSubmit={(event) => {
          event.preventDefault();
          const next = search.trim();
          if (next === query && page === 1) return;
          setQuery(next); setPage(1); setResult(null); setError("");
        }}><input aria-label={`Search ${current.title.toLowerCase()}`} value={search} maxLength={100} placeholder={`Search ${current.title.toLowerCase()}`} onChange={(event) => setSearch(event.target.value)} /><button className="admin-button" type="submit"><Search size={16} /> Search</button></form>
        {section === "products" && <select aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); setResult(null); setError(""); }}>
          <option value="">All categories</option>{categories.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
        </select>}
        {section !== "customers" && <select aria-label="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); setResult(null); setError(""); }}>
          <option value="">All statuses</option>{filters.map((option) => <option key={option} value={option}>{statusLabel(option)}</option>)}
        </select>}
      </div>
      {error ? <p className="admin-error" role="alert">{error} <button className="admin-button" onClick={reloadList}>Try again</button></p>
        : !result ? <p role="status" className="admin-muted">Loading {current.title.toLowerCase()}…</p>
        : result.items.length ? <div className="admin-entries">
          {section === "products" && (result.items as AdminProduct[]).map((item) => {
            const image = item.storefrontImages?.[0] ?? (item.storefrontImages ? undefined : getProduct(item.slug)?.images[0]);
            return <div className="admin-product-row" key={item.slug}>
              {image ? <Image src={adminImageUrl(image.src)} alt="" width={52} height={52} unoptimized /> : <span className="admin-thumb"><Boxes size={18} /></span>}
              <div><strong>{item.name}</strong><small>{categories.find(({ slug }) => slug === item.category)?.name ?? item.category}</small></div>
              <span>{item.quoteOnly || item.price === null ? "Quote only" : formatINR(item.price)}</span>
              <span className="admin-pill">{item.active ? "Visible" : "Hidden"}</span>
              <button type="button" className="admin-button" aria-label={`Edit ${item.name}`} onClick={() => { setEditor(item); setNotice(""); }}>Edit</button>
            </div>;
          })}
          {section === "orders" && (result.items as AdminOrder[]).map((item) => <OrderRecord key={item.orderNumber} order={item} onSaved={refreshStats} />)}
          {section === "customers" && (result.items as AdminCustomer[]).map((item) => <CustomerRecord key={item._id} customer={item} onOrders={(email) => navigate("orders", email)} />)}
          {section === "enquiries" && (result.items as AdminEnquiry[]).map((item) => <EnquiryRecord key={item.reference} enquiry={item} onSaved={refreshStats} />)}
        </div> : <p className="admin-muted">No {current.title.toLowerCase()} match this view.</p>}
      {result && <div className="admin-pagination"><span>{result.total.toLocaleString("en-IN")} {current.title.toLowerCase()}</span><div>
        <button className="admin-icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => { setPage(page - 1); setResult(null); }}><ChevronLeft size={18} /></button>
        <span>Page {page} of {result.pages}</span>
        <button className="admin-icon-button" aria-label="Next page" disabled={page >= result.pages} onClick={() => { setPage(page + 1); setResult(null); }}><ChevronRight size={18} /></button>
      </div></div>}
    </section>
  </div>;
}
