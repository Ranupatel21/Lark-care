"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Upload, X } from "lucide-react";
import { adminApi, adminImageUrl, type AdminProduct } from "./admin-api";
import { ApiError } from "@/lib/api";
import { categories, getProduct, type ProductImage } from "@/lib/catalog";

const blank: AdminProduct = { slug: "", name: "", category: categories[0]?.slug ?? "", subcategory: null, description: null, price: null, moq: null, unit: null, quoteOnly: true, active: true, specifications: [], revision: 0 };
const slugFor = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z\d]+/g, "-").replace(/^-|-$/g, "").slice(0, 180).replace(/-$/, "");

export function AdminProductForm({ product, onCancel, onSaved }: { product: AdminProduct | null; onCancel: () => void; onSaved: (product: AdminProduct) => void }) {
  const [draft, setDraft] = useState(product ? { ...product, revision: product.revision ?? 0 } : blank);
  const [busy, setBusy] = useState<"save" | "upload" | null>(null);
  const [error, setError] = useState("");
  const [customSlug, setCustomSlug] = useState(false);
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    editor.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  const images = draft.storefrontImages ?? (product ? getProduct(product.slug)?.images : undefined) ?? [];
  const category = categories.find(({ slug }) => slug === draft.category);
  const change = <K extends keyof AdminProduct>(key: K, value: AdminProduct[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const setImages = (value: ProductImage[]) => change("storefrontImages", value);
  const textField = (key: "name" | "unit" | "description") => ({
    value: draft[key] ?? "", onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      setDraft((current) => ({ ...current, [key]: value, ...(key === "name" && !product && !customSlug ? { slug: slugFor(value) } : {}) }));
    },
  });

  async function upload(files: File[]) {
    setError("");
    setBusy("upload");
    const added: ProductImage[] = [];
    try {
      if (images.length + files.length > 12) throw new Error("A product can have up to 12 photos.");
      if (files.some((file) => file.size > 5 * 1024 * 1024)) throw new Error("Each photo must be 5 MB or smaller.");
      for (const file of files) {
        const { src } = await adminApi.upload(file);
        added.push({ src, alt: draft.name });
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not upload photos.");
    } finally {
      if (added.length) setImages([...images, ...added]);
      setBusy(null);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy("save");
    setError("");
    try {
      if (!draft.slug) throw new Error("Enter a URL slug using letters or numbers.");
      const { item } = await adminApi.saveProduct({ ...draft, description: draft.description?.trim() || null, unit: draft.unit?.trim() || null }, Boolean(product));
      onSaved(item);
    } catch (error) {
      const issues = error instanceof ApiError && error.code === "VALIDATION_ERROR" ? (error.details as { path: string; message: string }[] | undefined) : null;
      setError(issues?.map(({ path, message }) => `${path || "Product"} – ${message}`).join(". ") || (error instanceof Error ? error.message : "Could not save the product."));
    } finally { setBusy(null); }
  }

  function moveImage(index: number, offset: number) {
    const next = [...images];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setImages(next);
  }

  return <form ref={editor} className="admin-editor admin-card" onSubmit={save}>
    <div className="admin-bar"><h2>{product ? "Edit product" : "Add product"}</h2><button className="admin-icon-button" type="button" aria-label="Close editor" disabled={Boolean(busy)} onClick={onCancel}><X size={20} /></button></div>
    <fieldset disabled={Boolean(busy)}>
      <div className="admin-fields">
        <label>Product name<input required minLength={2} maxLength={200} {...textField("name")} /></label>
        <label>URL slug<input required value={draft.slug} readOnly={Boolean(product)} maxLength={180} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" onChange={(event) => { setCustomSlug(true); change("slug", event.target.value); }} /></label>
        <label>Category<select value={draft.category} onChange={(event) => { const value = event.target.value; setDraft((current) => ({ ...current, category: value, subcategory: null })); }}>{categories.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}</select></label>
        <label>Subcategory<select value={draft.subcategory ?? ""} onChange={(event) => change("subcategory", event.target.value || null)}>
          <option value="">None</option>
          {draft.subcategory && !category?.subcategories.some(({ name }) => name === draft.subcategory) && <option>{draft.subcategory}</option>}
          {category?.subcategories.map(({ slug, name }) => <option key={slug}>{name}</option>)}
        </select></label>
        <label>Price (₹)<input type="number" min="0.01" max="10000000" step="0.01" required={!draft.quoteOnly} value={draft.price ?? ""} onChange={(event) => change("price", event.target.value === "" ? null : event.target.valueAsNumber)} /></label>
        <label>Minimum order<input type="number" min="1" max="100000" step="1" value={draft.moq ?? ""} onChange={(event) => change("moq", event.target.value === "" ? null : event.target.valueAsNumber)} /></label>
        <label>Unit<input maxLength={80} placeholder="Piece, box or pack" {...textField("unit")} /></label>
        <div className="admin-checks">
          <label><input type="checkbox" checked={draft.quoteOnly} onChange={(event) => change("quoteOnly", event.target.checked)} /> Quote only</label>
          <label><input type="checkbox" checked={draft.active} onChange={(event) => change("active", event.target.checked)} /> Visible on storefront</label>
        </div>
        <label className="admin-full">Description<textarea rows={4} maxLength={10000} {...textField("description")} /></label>
        <label className="admin-full">Supplier product URL<input type="url" maxLength={800} value={draft.sourceUrl ?? ""} onChange={(event) => change("sourceUrl", event.target.value || null)} /></label>
      </div>
      <div className="admin-editor-section">
        <div className="admin-bar"><h3>Photos</h3><label className="admin-upload"><Upload size={16} /> Upload photos
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void upload(files);
          }} /></label></div>
        <p className="admin-muted">JPEG, PNG or WebP up to 5 MB. The first photo is used on product cards.</p>
        {images.length > 0 && <div className="admin-image-grid">{images.map(({ src, alt }, index) => <div className="admin-image-tile" key={`${src}-${index}`}>
          <Image src={adminImageUrl(src)} alt={alt || draft.name} width={120} height={95} unoptimized />
          <input aria-label={`Description for photo ${index + 1}`} maxLength={240} value={alt} onChange={(event) => setImages(images.map((image, i) => i === index ? { ...image, alt: event.target.value } : image))} />
          <div className="admin-image-actions">
            <button type="button" aria-label={`Move photo ${index + 1} left`} disabled={!index} onClick={() => moveImage(index, -1)}><ChevronLeft size={16} /></button>
            <button type="button" aria-label={`Move photo ${index + 1} right`} disabled={index === images.length - 1} onClick={() => moveImage(index, 1)}><ChevronRight size={16} /></button>
            <button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => setImages(images.filter((_, i) => i !== index))}><X size={16} /></button>
          </div>
        </div>)}</div>}
      </div>
      <div className="admin-editor-section">
        <div className="admin-bar"><h3>Specifications</h3><button className="admin-button" type="button" disabled={draft.specifications.length >= 80} onClick={() => change("specifications", [...draft.specifications, { label: "", value: "" }])}><Plus size={16} /> Add specification</button></div>
        {draft.specifications.map((spec, index) => <div className="admin-spec" key={index}>
          <input aria-label={`Specification ${index + 1} name`} placeholder="Name" required maxLength={150} value={spec.label} onChange={(event) => change("specifications", draft.specifications.map((row, i) => i === index ? { ...row, label: event.target.value } : row))} />
          <input aria-label={`Specification ${index + 1} value`} placeholder="Value" required maxLength={2000} value={spec.value} onChange={(event) => change("specifications", draft.specifications.map((row, i) => i === index ? { ...row, value: event.target.value } : row))} />
          <button className="admin-icon-button" type="button" aria-label={`Remove specification ${index + 1}`} onClick={() => change("specifications", draft.specifications.filter((_, i) => i !== index))}><X size={16} /></button>
        </div>)}
      </div>
    </fieldset>
    {error && <p className="admin-error" role="alert">{error}</p>}
    <div className="admin-actions"><button className="admin-button admin-primary" disabled={Boolean(busy)}>{busy === "save" ? "Saving…" : busy === "upload" ? "Uploading photos…" : "Save product"}</button><button className="admin-button" type="button" disabled={Boolean(busy)} onClick={onCancel}>Cancel</button></div>
  </form>;
}
