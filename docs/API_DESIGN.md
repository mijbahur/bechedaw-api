# API design

Base: `/api` (Express, matching the current app mount). Better Auth owns `/api/auth/*` (mount its handler BEFORE `express.json()`).
The web app proxies `/api/*` to the API via a Next.js rewrite, so the browser sees one origin (no CORS issues).

## Conventions
- Success: `{ data, meta? }`. List meta: `{ page, limit, total, totalPages }`.
- Error: `{ error: { code, message, details? } }`. Codes: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `RATE_LIMITED` 429, `INTERNAL` 500.
- Pagination: `?page=1&limit=12` (default 12, max 50). Every list endpoint uses the same `paginate()` helper.
- Auth: `Authorization: Bearer <jwt>`. Verify with `jose` against `/api/auth/jwks`, then load role, sellerStatus, isBanned from the DB.
- Middleware order: `requireAuth` -> `loadUser` (403 if banned) -> `requireRole` -> `requireApprovedSeller` -> runtime request validation (without Zod).
- Access codes below: **P** public, **U** any logged-in user, **B** buyer (user or seller, never on own listing), **S** approved seller, **A** admin.
- Ownership is checked in services. Other people's resources return 403 (or 404 if existence should not leak).

## Public and shared
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/listings` | P | Query: `q, category (slug), minPrice, maxPrice, condition, location, sort (newest\|price_asc\|price_desc\|popular), page, limit`. Only approved, non-deleted. `q` uses `$text`; `location` = escaped case-insensitive match |
| GET | `/listings/featured` | P | `isFeatured`, approved, limit 8 |
| GET | `/listings/:id` | P | Approved only (owner/admin can see any status). Increments `views` unless viewer is the seller |
| GET | `/categories` | P | Active only. Includes `listingCount` |
| GET | `/categories/popular` | P | Aggregation: top categories by approved listing count |
| GET | `/sellers/:id` | P | Public profile: name, business name, image, ratingAvg/Count, approved listings |
| GET | `/reviews` | P | `?sellerId=` or `?listingId=`, paginated |
| GET | `/reviews/testimonials` | P | Top rated recent reviews for home |
| POST | `/ai/chat` | P | See AI section. Rate limited |
| POST | `/contact` | P | Optional; may be UI-only |

## Any logged-in user (U)
| Method | Path | Notes |
|---|---|---|
| GET, PATCH | `/me` | PATCH: name, profileImage, phone, address (sellers also businessName, businessDescription). Never role/status |
| GET | `/me/wishlist` | Populated listings |
| PUT, DELETE | `/me/wishlist/:listingId` | Idempotent |
| GET | `/notifications` | `?unread=true`, paginated |
| PATCH | `/notifications/:id/read`, `/notifications/read-all` | |
| POST | `/uploads/sign` | Body `{ kind: "listing"\|"profile"\|"document" }` -> signed Cloudinary params. Document kind is private |
| POST | `/seller-applications` | Body `{ businessName, businessDescription, nidOrDocument: { url, publicId } }`. Business name 1-100 chars, description 1-1000. Role user, or role seller with status pending/rejected and no pending application |
| GET | `/seller-applications/me` | Latest application + status as `{ data: application \| null }` |

For `POST /uploads/sign` with `{ kind: "document" }`, `data` contains
`{ cloudName, apiKey, timestamp, signature, folder, publicId, type:
"authenticated", resourceType: "raw" }`. Upload the file to Cloudinary's
`raw/upload` endpoint using those signed values. Store the returned `secure_url`
and `public_id` in `nidOrDocument`; document access remains private and must use
an admin-signed URL when reviewed.

## Buyer (B)
| Method | Path | Notes |
|---|---|---|
| POST | `/orders` | Body `{ listingId, shippingAddress }` -> `201 { data: { id, orderNumber } }`. Server reads price from DB; listing must be approved and not own |
| GET | `/orders/my` | Buyer's orders (also powers seller "My Purchases"). Filters: `status` |
| GET | `/orders/:id` | Buyer, that order's seller, or admin |
| PATCH | `/orders/:id/cancel` | Only while `unpaid` and `pending` |
| PATCH | `/orders/:id/deliver` | Buyer only, only from `shipped` |
| POST | `/orders/:id/refund-request` | Paid orders in confirmed/shipped/delivered; one open request |
| GET | `/orders/:id/receipt` | Optional PDF, paid orders only |
| POST | `/payments/checkout` | Body `{ orderId }` -> `{ url }`. See Payment flow |
| GET | `/payments/callback` | Gateway return. Verifies server-side, then redirects to web success/failure page |
| POST | `/payments/webhook` | Backup confirmation. Raw body + signature check, no user auth |
| GET | `/payments/my` | Payment history (buyer dashboard `/dashboard/user/payments`) |
| POST | `/reviews` | Body `{ orderId, rating (1-5), comment }`. Delivered order, reviewer is buyer, once per order |
| GET | `/reviews/my` | |
| GET | `/dashboard/user` | Overview stats |

## Approved seller (S) — pending/rejected/suspended sellers get 403
| Method | Path | Notes |
|---|---|---|
| GET | `/seller/listings` | Own listings only (seller ID comes from auth); all statuses except hard-deleted; filters: `status, page, limit` (default 12, max 50) |
| GET | `/seller/listings/:id` | Own listing details only; seller ID comes from auth |
| POST | `/listings` | Creates as `pending` |
| PATCH | `/seller/listings/:id` | Own only. Rules in BUSINESS_RULES (edit lock) |
| DELETE | `/seller/listings/:id` | Own only. Blocked for confirmed/shipped orders; hard or soft delete per rules |
| GET | `/seller/sales` | Orders received; filters `status, paymentStatus` |
| PATCH | `/orders/:id/ship` | Seller of that order, only from `confirmed` |
| GET | `/seller/payments` | Payments for own sales |
| GET | `/dashboard/seller` | Overview stats |

## Admin (A)
| Method | Path | Notes |
|---|---|---|
| GET | `/dashboard/admin` | Platform stats |
| GET | `/admin/users` | `?search=name/email&role=&banned=&page=` |
| GET | `/admin/users/:id` | Details + their orders |
| PATCH | `/admin/users/:id/ban` | `{ isBanned }`. When banning: revoke sessions, hide seller listings. Cannot ban admins/self |
| PATCH | `/admin/users/:id/promote` | Role user -> seller + approved |
| GET | `/admin/sellers` | `?status=pending\|approved\|rejected\|suspended` |
| GET | `/admin/seller-applications` | `?status=` |
| GET | `/admin/seller-applications/:id` | Detail view for the "Review seller application" screen (includes NID/document via signed URL) |
| PATCH | `/admin/seller-applications/:id/approve` | Transaction (see DB doc) |
| PATCH | `/admin/seller-applications/:id/reject` | `{ reason }` |
| PATCH | `/admin/sellers/:id/suspend` | `{ suspended: boolean }`; toggles listings hidden/restored |
| GET | `/admin/sellers/:id/listings`, `/admin/sellers/:id/sales` | |
| GET | `/admin/listings` | Search, filter (`status, category, seller`), sort, paginate |
| PATCH | `/admin/listings/:id/approve`, `/reject` (`{reason}`), `/feature` (`{isFeatured}`) | |
| DELETE | `/admin/listings/:id` | Removal follows soft-delete rules |
| GET, POST | `/admin/categories` | |
| PATCH, DELETE | `/admin/categories/:id` | Delete -> 409 if any listing references it |
| GET | `/admin/orders`, `/admin/orders/:id` | Filters: `q, status, paymentStatus, from, to` |
| PATCH | `/admin/orders/:id/refund` | `{ decision: "approve"\|"reject" }`. Approve calls gateway refund |
| GET | `/admin/transactions` | Payments with buyer/seller via `$lookup` |
| GET | `/admin/transactions/summary` | Revenue totals |
| GET | `/admin/reviews`; DELETE `/admin/reviews/:id` | |

## Payment flow (Stripe Checkout; SSLCommerz follows the same shape)
1. `POST /payments/checkout {orderId}`: load order; must be buyer's, `pending` + `unpaid`, listing still `approved` and price equal to `order.amount` (else cancel order, 409). Create `payments` row (`pending`, new `transactionId`), create a Checkout Session with metadata `{orderId, paymentId}`, `success_url = <PUBLIC_API_URL>/api/payments/callback?session_id={CHECKOUT_SESSION_ID}`, `cancel_url = <WEB_URL>/dashboard/user/orders/<id>`. Return `{ url }`.
2. `GET /payments/callback`: retrieve the session from Stripe; if `payment_status = paid` and amount matches DB, run the idempotent success transaction; redirect to `<WEB_URL>/checkout/success?orderId=`. Otherwise mark `failed` and redirect to the failure page.
3. `POST /payments/webhook` (`checkout.session.completed`): same idempotent handler (covers a closed browser tab).
4. SSLCommerz equivalent: success/fail/cancel/IPN endpoints; always call the validation API and compare amount before marking paid.
Never mark paid from the browser redirect alone.

## Validation (same rules mirrored in the frontend; runtime validation does not use Zod)
| Field | Rule |
|---|---|
| password | min 6, at least one uppercase and one lowercase |
| email | valid, unique |
| name | 2-60 chars |
| phone | 7-15 digits (optional +) |
| listing.title | 5-100 chars |
| listing.description | 20-2000 chars |
| listing.price | integer, 1 to 100,000,000 |
| listing.images | 1-6 items, https URLs from Cloudinary |
| listing.condition | enum |
| listing.categoryId | must exist and be active |
| review.rating | integer 1-5; comment 3-1000 chars |
| shippingAddress | name, phone, address, city all required |
| refund reason | 10-500 chars |

## Dashboard stats (all built with aggregation pipelines on the backend)
- `/dashboard/user`: `{ totalOrders, totalSpent /*paid, not refunded*/, wishlistCount, recentOrders[5], recentReviews[5] }`
- `/dashboard/seller`: `{ listings:{approved,pending,sold,rejected}, ordersReceived, revenue, pendingShipments /*status confirmed*/, recentOrders[5], monthlyRevenue[{month,revenue}], monthlyOrders[{month,count}], statusDistribution[], topListingsByViews[5] }`
- `/dashboard/admin`: `{ totals:{users, sellers:{pending,approved}, listings:{approved,pending,sold}, orders, revenue}, monthlyListings[], monthlyOrders[], monthlyRevenue[], popularCategories[], pendingApplications, approvalTrend[{month,approved,rejected}] }`
- Operators to use: `$match`, `$group`, `$project`, `$lookup`, `$sort`, `$facet`, `$dateTrunc`/`$month`. Revenue = sum of `payments.amount` where `status:"paid"` (no commission is defined). Last 12 months, zero-filled months allowed in the service.

## AI assistant contract
- `POST /ai/chat` body `{ messages: [{ role: "user"|"assistant", content }] }` (last 10 turns, each max 1000 chars).
- Response `{ data: { reply, listings: [{ id, title, price, image, condition, location }] } }`.
- Gemini function calling with one tool `searchListings({ q, category, minPrice, maxPrice, condition, location })` that reuses the listings search service. Model sees safe fields only. System prompt: answer from tool results only, never invent listings/prices/availability, explain platform FAQs (buying, selling, payment, reviews).
- Rate limit per IP/user (e.g. 20/min). Provider errors -> `503` with a friendly message; the UI shows a retry.

## Security and platform
Security headers are configured explicitly in Express (no Helmet dependency); CORS allow-list from env (`WEB_URL`), rate limit on auth and AI routes, body size limits, webhook route with raw body, no stack traces to clients, secrets only in env.
