# Lark Care — storefront + API

Monorepo with two independent apps:

| App | Stack | Purpose |
|---|---|---|
| `apps/storefront` | Next.js 16 (App Router), React 19, Tailwind 4 | Catalogue, cart, checkout UI, RFQ, account |
| `apps/api` | Node 20+, Express 5, TypeScript, MongoDB + Mongoose, Zod, JWT, bcryptjs, Razorpay SDK | Pricing, orders, payments, webhooks, RFQ, auth, addresses |

## Architecture in one paragraph

The storefront **browses a static catalogue** (`apps/storefront/src/data/catalog.json`: 15 categories, 100 products), so pages are fast and work without the API. **Money is decided only by the API**: the browser sends product slugs and quantities; the API re-prices them from MongoDB, creates a *pending* order and a Razorpay order for that amount, and only marks the order **paid** after (a) a verified Razorpay signature **and** a server-to-server confirmation from Razorpay, or (b) a verified webhook. The same `catalog.json` seeds MongoDB (`npm run seed`), so there is one source of truth.

```
Browser --slugs+qty--> POST /api/payments/razorpay/order --> Order(pending) + Razorpay order (amount from DB)
Browser <-- Razorpay Checkout (card/UPI never touches our servers) --> Razorpay
Browser --ids+signature--> POST /api/payments/razorpay/verify --> HMAC check -> fetch payment from Razorpay -> Order(paid)
Razorpay --signed webhook--> POST /api/webhooks/razorpay --> HMAC over RAW body -> dedupe by event id -> Order(paid|failed)
```

### Purchase journeys
- **B2C direct purchase**: products with a listed price (19 today) go Cart -> Checkout -> Razorpay.
- **B2B RFQ / bulk**: every other product (81 today), and any product via *Request quote for bulk pricing*, goes to a separate **quote list** -> `/wholesale` -> `POST /api/rfq`. Quote-only products are rejected from the payable cart on both client and server (`422 CART_INVALID`, code `QUOTE_ONLY`).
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

## Product photos and catalogue data

* `catalog.json` was checked against https://www.larkcare.in/ on 2026-11-21: the full category/product list, plus prices, MOQ, specs and full-size image URLs for the 19 products in *Medical Accessories And Equipments* (the only category page read in full).
* **Photos are not bundled yet.** The build environment could not reach `wlimg.com` (the site's image host). On a machine with internet:
  ```bash
  cd apps/storefront
  npm run sync:images -- --limit 3     # trial run
  npm run sync:images                  # all 100 products
  ```
  It saves original files to `public/products/<category>/<slug>/N.ext`, writes `src/data/product-images.json`, and `scripts/sync-report.json` (low-confidence matches, duplicates, failures). Until a product has a local photo the UI shows a neutral "image unavailable" tile. **Review the report before publishing**; the script has been tested against a local mock server only, not the live site.
* The live site has **no subcategories** (Category -> Product). The model and UI support them (`subcategories` / `subcategory`) and render them only when present. *Other Products* is a grouping used here for the 15 products the live site lists directly under *Products* without a category.
* Live-site prices are marketplace-style "approx." prices with MOQ (e.g. Rs 1.50/piece, MOQ 2000). Confirm you want to charge them; set a product's `quoteOnly: true` in `catalog.json` (and re-seed) to take it off direct sale.

## Security notes
Secrets only via env; `.env*` is git-ignored. The browser never supplies prices. Signatures are compared in constant time. Webhooks are verified on raw bytes with event-id de-duplication (unique index). Helmet, CORS allow-list, rate limits on auth/payments/RFQ, 100 kb JSON limit, Zod validation, uniform "bad credentials"/"order not found" errors. No card data is received or stored. Guest order access uses a random token stored only as a SHA-256 hash.

## Known gaps
* No order-confirmation **email** (on-screen confirmation only; hook point: `onOrderPaid` in `apps/api/src/app.ts`).
* No admin UI for orders/RFQs (data lives in MongoDB collections `orders`, `payments`, `rfqs`).
* Not implemented: international payments, refunds UI, stock levels, GST invoices.
* Saved addresses exist in the API but checkout does not yet pre-fill from them.
* Prices/specs for the 81 products outside the first category were carried over from the earlier catalogue and not re-verified in this pass.
