#!/usr/bin/env node
/**
 * Downloads real product photos (Rapid Diagnostic products from astamdiagno.com; any product with a sourceUrl) into public/products/<category>/<slug>/
 * and writes src/data/product-images.json (slug -> local paths). Nothing is hotlinked afterwards.
 *
 *   npm run sync:images                 # all products
 *   npm run sync:images -- --limit 5    # try a few first
 *
 * Polite by design: honours robots.txt, identifies itself, rate-limits, never bypasses logins/CAPTCHAs,
 * keeps original image bytes (no re-encoding, so quality/aspect ratio are untouched) and is resumable.
 * Products whose photos cannot be matched with confidence are listed in scripts/sync-report.json for manual review.
 */
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const catalogPath = path.resolve(arg("catalog", path.join(root, "src/data/catalog.json")));
const publicDir = path.resolve(arg("public-dir", path.join(root, "public")));
const imagesJson = path.resolve(arg("images-json", path.join(root, "src/data/product-images.json")));
const reportPath = path.resolve(arg("report", path.join(root, "scripts/sync-report.json")));
const delay = Number(arg("delay", 1200));
const limit = Number(arg("limit", Infinity));
const imageRe = new RegExp(`https?://[\\w.-]*${arg("image-host", "wlimg\\.com")}/[^"'\\s)<>\\\\]*?/bc-full/[^"'\\s)<>\\\\]+?\\.(?:jpe?g|png|webp)`, "gi");
const ogImage = (html) => (html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ?? [])[1] ?? null;
const UA = "LarkCareCatalogSync/1.0 (+owner migrating own catalogue; contact info@larkcare.in)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function robotsAllows(url) {
  try {
    const u = new URL(url);
    const res = await fetch(`${u.origin}/robots.txt`, { headers: { "User-Agent": UA } });
    if (!res.ok) return () => true;
    let applies = false; const disallow = [];
    for (const line of (await res.text()).split(/\r?\n/)) {
      const [k, ...v] = line.split(":"); const key = k.trim().toLowerCase(); const val = v.join(":").trim();
      if (key === "user-agent") applies = val === "*";
      else if (applies && key === "disallow" && val) disallow.push(val);
    }
    return (p) => !disallow.some((d) => p.startsWith(d));
  } catch { return () => true; }
}

const idOf = (url) => (url.match(/(\d{6,9})(?:_\d+)?\.[a-z]+$/i) ?? [])[1] ?? null;
const extOf = (url) => (url.match(/\.(jpe?g|png|webp)$/i)?.[1] ?? "jpg").toLowerCase().replace("jpeg", "jpg");

/** Choose which photos on a product page belong to THIS product (pages can also show related items). */
function pickImages(urls, product) {
  const unique = [...new Set(urls)];
  if (!unique.length) return { images: [], confidence: "none" };
  const knownIds = new Set((product.imageSources ?? []).map(idOf).filter(Boolean));
  const byKnown = unique.filter((u) => knownIds.has(idOf(u)));
  if (byKnown.length) return { images: byKnown, confidence: "known-id" };
  const stem = product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const named = unique.find((u) => path.basename(u).toLowerCase().startsWith(stem.slice(0, Math.max(8, Math.floor(stem.length * 0.7)))));
  if (named) { const id = idOf(named); return { images: unique.filter((u) => idOf(u) === id), confidence: "name-match" }; }
  const id = idOf(unique[0]);
  return { images: unique.filter((u) => idOf(u) === id), confidence: "first-on-page" };
}

async function get(url, binary = false) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: binary ? "image/*" : "text/html" }, redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return binary ? { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") ?? "" } : res.text();
}

const catalog = JSON.parse(await fs.readFile(catalogPath, "utf8"));
const existing = await fs.readFile(imagesJson, "utf8").then(JSON.parse).catch(() => ({}));
const result = { ...existing };
const report = { startedAt: new Date().toISOString(), downloaded: 0, skippedExisting: 0, products: {}, duplicates: [] };
const owner = new Map();
const allowed = await robotsAllows(catalog.products[0]?.sourceUrl ?? "https://www.larkcare.in/");

for (const product of catalog.products.slice(0, limit)) {
  if (!product.sourceUrl) { report.products[product.slug] = { status: "no-source-url" }; continue; }
  if (!allowed(new URL(product.sourceUrl).pathname)) { report.products[product.slug] = { status: "blocked-by-robots" }; continue; }
  try {
    const html = await get(product.sourceUrl);
    // WordPress product pages (Astam): the page's og:image is the product's main photo.
    const og = /astamdiagno\.com/.test(product.sourceUrl) ? ogImage(html) : null;
    const { images, confidence } = og ? { images: [og], confidence: "og-image" } : pickImages(html.match(imageRe) ?? [], product);
    if (!images.length) { report.products[product.slug] = { status: "no-images-found" }; await sleep(delay); continue; }
    const saved = [];
    for (const [i, url] of images.entries()) {
      if (owner.has(url) && owner.get(url) !== product.slug) { report.duplicates.push({ url, products: [owner.get(url), product.slug] }); continue; }
      owner.set(url, product.slug);
      const rel = `products/${product.category}/${product.slug}/${i + 1}.${extOf(url)}`;
      const file = path.join(publicDir, rel);
      await fs.mkdir(path.dirname(file), { recursive: true });
      const have = await fs.stat(file).then((s) => s.size > 1024).catch(() => false);
      if (have) report.skippedExisting++;
      else {
        const { buf, type } = await get(url, true);
        if (!type.startsWith("image/") || buf.length < 1024) throw new Error(`not an image (${type}, ${buf.length}B)`);
        await fs.writeFile(file, buf); report.downloaded++;
        await sleep(delay / 2);
      }
      saved.push({ src: `/${rel}`, alt: `${product.name}${i ? ` – view ${i + 1}` : ""}`, source: url, sha256: crypto.createHash("sha256").update(await fs.readFile(file)).digest("hex") });
    }
    result[product.slug] = saved.map(({ src, alt }) => ({ src, alt }));
    report.products[product.slug] = { status: "ok", confidence, count: saved.length, needsReview: confidence === "first-on-page", sources: saved.map((s) => ({ source: s.source, sha256: s.sha256 })) };
  } catch (e) { report.products[product.slug] = { status: "error", message: e.message }; }
  await sleep(delay);
}
// A given photo file must never serve two unrelated products.
const hashes = new Map();
for (const [slug, r] of Object.entries(report.products)) for (const s of r.sources ?? []) hashes.set(s.sha256, [...(hashes.get(s.sha256) ?? []), slug]);
report.duplicateContent = [...hashes.entries()].map(([sha256, v]) => ({ sha256, products: [...new Set(v)] })).filter((d) => d.products.length > 1);

await fs.mkdir(path.dirname(imagesJson), { recursive: true });
await fs.mkdir(path.dirname(reportPath), { recursive: true });
await fs.writeFile(imagesJson, JSON.stringify(result, null, 1) + "\n");
await fs.writeFile(reportPath, JSON.stringify(report, null, 1) + "\n");
const ok = Object.values(report.products).filter((p) => p.status === "ok").length;
console.log(`Products with images: ${ok}/${Math.min(limit, catalog.products.length)} | files downloaded: ${report.downloaded} (existing: ${report.skippedExisting})`);
console.log(`Needs manual review: ${Object.values(report.products).filter((p) => p.needsReview).length} | duplicates: ${report.duplicates.length + report.duplicateContent.length} | failures: ${Object.values(report.products).filter((p) => p.status === "error" || p.status === "no-images-found").length}`);
console.log(`Report: ${path.relative(process.cwd(), reportPath)}`);
