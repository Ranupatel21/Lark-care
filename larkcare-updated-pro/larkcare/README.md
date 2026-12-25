# Lark Care — storefront + API

Monorepo with three apps:

| App | Stack | Purpose |
|---|---|---|
| `apps/storefront` | Next.js 16 (App Router), React 19, Tailwind 4 | Catalogue, cart, checkout UI, RFQ, account |
| `apps/admin` | Next.js 16 (App Router), React 19 | Local operator sign-in, product and order management |
| `apps/api` | Node 20+, Express 5, TypeScript, MongoDB + Mongoose, Zod, JWT, bcryptjs, Razorpay SDK | Pricing, orders, payments, webhooks, RFQ, auth, addresses |

## Architecture in one paragraph

The storefront **browses a static catalogue** (`apps/storefront/src/data/catalog.json`: 7 categories, 110 products), so pages are fast and work without the API. **Money is decided only by the API**: the browser sends product slugs and quantities; the API re-prices them from MongoDB, creates a *pending* order and a Razorpay order for that amount, and only marks the order **paid** after (a) a verified Razorpay signature **and** a server-to-server confirmation from Razorpay, or (b) a verified webhook. The same `catalog.json` seeds MongoDB (`npm run seed`), so there is one source of truth.

```
Browser --slugs+qty--> POST /api/payments/razorpay/order --> Order(pending) + Razorpay order (amount from DB)
Browser <-- Razorpay Checkout (card/UPI never touches our servers) --> Razorpay
Browser --ids+signature--> POST /api/payments/razorpay/verify --> HMAC check -> fetch payment from Razorpay -> Order(paid)
Razorpay --signed webhook--> POST /api/webhooks/razorpay --> HMAC over RAW body -> dedupe by event id -> Order(paid|failed)
```

### Purchase journeys
- **B2C direct purchase**: products with a listed price (4 today) go Cart -> Checkout -> Razorpay.
- **B2B RFQ / bulk**: every other product (106 today), and any product via *Request quote for bulk pricing*, goes to a separate **quote list** -> `/wholesale` -> `POST /api/rfq`. Quote-only products are rejected from the payable cart on both client and server (`422 CART_INVALID`, code `QUOTE_ONLY`).
- Online payment is **India / INR only**. International payments are *not implemented*; `/api/payments/providers` reports this honestly and checkout shows "request a quote".

## Quick start (development)

Prerequisites: Node 20+, MongoDB 4.2+ (6+ or Atlas recommended).

```bash
# 1) API
cd apps/api
cp .env.example .env          # fill MONGODB_URI, JWT_SECRET, Razorpay TEST keys
npm install
npm run seed                  # loads categories + products (idempotent upsert, never deletes)
npm run dev                   # http://localhost:4000

# 2) Storefront (second terminal)
cd apps/storefront
cp .env.example .env.local    # NEXT_PUBLIC_API_URL=http://localhost:4000
npm install
npm run dev                   # http://localhost:3000
```

### Production
```bash
cd apps/api        && npm ci && npm run build && NODE_ENV=production npm start
cd apps/storefront && npm ci && npm run build && npm start
```
Checks: `npm run lint`, `npm run typecheck`, `npm test` (API; needs a local MongoDB, override with `TEST_MONGODB_URI`).

## Store admin

Register a dedicated operator account through the storefront. From `apps/api`, run `npm run admin:grant -- operator@example.com` against the same database as the API. In a separate terminal, start the operator app from `apps/admin` with `npm ci` and `npm run dev`. Open `http://localhost:3001/` while the API is running. The storefront and operator apps run on separate ports and use the same backend and database.

Admin API access defaults to loopback in development and is disabled in production. Keep `/api/admin` out of public reverse-proxy routes. For a private HTTPS loopback setup, explicitly enable `ADMIN_ACCESS=loopback`, set `ADMIN_CORS_ORIGINS` to the admin app’s origin, and use matching loopback hostnames for the admin app and API.

The panel manages product listings and photos, fulfillment and tracking for paid orders, customer records, and enquiry status. Uploaded photos are stored in MongoDB. Include the product image collection when backing up the database. Product edits and additions made in the panel are preserved by catalogue seeding.

## Razorpay configuration

1. Create a Razorpay account and stay in **Test Mode**.
2. *Settings > API Keys > Generate Test Key*: put `RAZORPAY_KEY_ID` (`rzp_test_...`) and `RAZORPAY_KEY_SECRET` in `apps/api/.env`. The secret is **server-only**; the storefront only receives the public key id.
3. *Settings > Webhooks > Add*: URL `https://<your-api-host>/api/webhooks/razorpay`, choose a secret -> `RAZORPAY_WEBHOOK_SECRET`; events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`. For local development expose the API with a tunnel (e.g. ngrok); Razorpay must be able to reach it.
4. Keep *auto-capture* enabled in the dashboard (recommended). If your account captures manually, set `RAZORPAY_AUTO_CAPTURE=true` so the server captures `authorized` payments.
5. Use Razorpay's documented test cards / UPI IDs. Test keys never charge real money.

**Going live** (requires your KYC-approved account): generate *Live* keys, store them in your host's secret manager, create the same webhook in Live mode with a new secret, set `NODE_ENV=production`, `CORS_ORIGINS` to your real storefront origin(s), a strong `JWT_SECRET`, and `NEXT_PUBLIC_API_URL` to the HTTPS API URL. Then make one small real payment and refund it.

### Commercial settings (API `.env`; blank = not configured)
`SHIPPING_FLAT_INR`, `FREE_SHIPPING_THRESHOLD_INR`, `TAX_RATE_PERCENT`. When blank the UI says shipping is "confirmed at dispatch" and shows no tax line. **Decide GST treatment with your accountant before enabling live payments**; catalogue prices are the prices published on the old site.

## API reference (all under `/api`)
| Method & path | Auth | Notes |
|---|---|---|
| `GET /health` | none | DB + config flags only, never secrets |
| `GET /categories`, `/categories/:slug`, `/products`, `/products/:slug` | none | `purchasable` flag; filters `category, q, purchasable, page, limit` |
| `POST /cart/validate` | none | Re-prices cart from DB; totals in paise |
| `POST /auth/register`, `/auth/login`, `GET /auth/me` | none / JWT | bcrypt (cost 12), JWT |
| `GET/POST/PUT/DELETE /addresses` | JWT | Single default shipping/billing enforced |
| `POST /payments/razorpay/order` | optional JWT | Validate -> pending Order -> Razorpay order; returns one-time `accessToken` for guests |
| `POST /payments/razorpay/verify` | signature | HMAC + server-side confirmation; idempotent |
| `POST /payments/razorpay/sync` | token / JWT | Pulls authoritative state from Razorpay (failed/pending recovery) |
| `POST /webhooks/razorpay` | signature | Raw-body HMAC, duplicate-event protection |
| `GET /orders`, `GET /orders/:orderNumber?token=` | JWT / token | Owner or token holder only (404 otherwise) |
| `POST /rfq`, `GET /rfq` | optional / JWT | `type: "rfq"` or `"contact"` |
| `GET /payments/providers` | none | Which payment methods are actually enabled |

Order states: `pending_payment -> paid | payment_failed | cancelled`. A failed attempt can be followed by a successful retry; a paid order is never downgraded.

## Catalogue (follows the Life-O-Line brochure + Astam)

**Categories and products follow the Life-O-Line Technologist brochure exactly**, in brochure order:

| Category | Products |
|---|---|
| Infusion Therapy | 10 |
| Anesthesia & Respiratory Care | 28 |
| Gastroenterology | 3 |
| Urology & Nephrology | 15 |
| Surgery & Drainage System | 10 |
| Miscellaneous | 12 |
| **Rapid Diagnostic** (structure from astamdiagno.com) | 32, in 5 subcategories: Infection (19), Cardiac Markers (5), Fertility (3), Urine (3), Tumour Markers (2) |

Total: **7 categories, 110 products, 5 subcategories.** The brochure has no subcategories, so only Rapid Diagnostic has them; the UI shows subcategories only where they exist. Sizes/variants from the brochure (e.g. "Adult / Paediatric", "14G to 26G") are kept as product specifications. A few obvious brochure typos were corrected in names (e.g. *Transtution -> Transfusion*, *Baug -> Bag*, *Ventury -> Venturi*).

* **Photos:** the 78 brochure products use the real product photos extracted from the brochure PDF (`public/products/<category>/<slug>/1.png`, mapped by page position and verified by eye). They are small (about 250 px wide), so they look best at card size; replace with higher-resolution files from the manufacturer if you have them (same path, same filename).
* **Rapid Diagnostic photos are not bundled** (no internet access when this was built). On a machine with internet run `cd apps/storefront && npm run sync:images -- --limit 3` then `npm run sync:images`. It reads each Astam product page's main (`og:image`) photo, saves it locally, updates `src/data/product-images.json` and writes `scripts/sync-report.json`. It has only been tested against a local mock server. Until then those 32 products show a neutral placeholder.
* **Prices:** the brochure has no prices, so everything is *Request quote* except 4 products whose generic equivalent had a published price on the earlier Lark Care listing and was carried over: Bain Circuit (Rs 220, MOQ 50), Nebuliser Compressor Machine (Rs 625, MOQ 8), Cautery Pencil (Rs 65, MOQ 20), Transducer Protector (Rs 5.50, MOQ 100). **Confirm these before going live**, or set `quoteOnly: true` in `catalog.json` and re-seed.
* The brochure is Life-O-Line Technologist's (Ahmedabad) catalogue. Make sure you are authorised to list its products and use its photos.

## Security notes
Secrets only via env; `.env*` is git-ignored. The browser never supplies prices. Signatures are compared in constant time. Webhooks are verified on raw bytes with event-id de-duplication (unique index). Helmet, CORS allow-list, rate limits on auth/payments/RFQ, 100 kb JSON limit, Zod validation, uniform "bad credentials"/"order not found" errors. No card data is received or stored. Guest order access uses a random token stored only as a SHA-256 hash.

## Known gaps
* No order-confirmation **email** (on-screen confirmation only; hook point: `onOrderPaid` in `apps/api/src/app.ts`).
* Not implemented: international payments, refunds UI, stock levels, GST invoices.
* Saved addresses exist in the API but checkout does not yet pre-fill from them.
* Astam product pages (specifications, descriptions) were not read individually; Rapid Diagnostic products currently have name and subcategory only.
