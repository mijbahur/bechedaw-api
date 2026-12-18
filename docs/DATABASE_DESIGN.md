# Database design (MongoDB)

Driver: native `mongodb`. Define data interfaces in each module's `.model.ts`; validate runtime input without Zod. Money = integer BDT (taka). Gateway currency comes from env `PAYMENT_CURRENCY`; convert to the gateway's minor unit only at the gateway boundary.
IDs are ObjectId in DB, strings in API. All collections have `createdAt`; mutable ones have `updatedAt`.
Decisions that fix gaps in the original brief are marked **[decision]**.

## Better Auth (managed by the library, do not hand-write)
Better Auth creates `session`, `account` (holds password hashes), `verification`, `jwks`. Configure:
- `user.modelName: "users"` so our `users` collection is Better Auth's user table.
- `user.fields: { image: "profileImage" }` to match the brief's field name.
- `user.additionalFields`: `role`, `sellerStatus`, `isBanned`, `phone`, `address`, `businessName`, `businessDescription`; `role`, `sellerStatus`, `isBanned` use `input: false`.
- A `databaseHooks.user.create.before` hook sets `role`/`sellerStatus` from the sign-up `intent` (`buy` -> user/null, `sell` -> seller/pending). Clients can never send role.
- `wishlist`, `ratingAvg`, `ratingCount` are written only by API repositories.
- JWT plugin issues the token; the API verifies it with `jose` + the JWKS endpoint.

## users
```ts
{ _id, name, email /*unique, lowercase*/, emailVerified, profileImage?, phone?, address?,
  role: "admin"|"user"|"seller",
  sellerStatus: null|"pending"|"approved"|"rejected"|"suspended",   // [decision] added "suspended"
  businessName?, businessDescription?,
  isBanned: boolean /*default false*/,
  wishlist: ObjectId[] /*listing ids*/,
  ratingAvg: number /*default 0, sellers*/, ratingCount: number /*default 0*/,   // [decision] denormalized from reviews
  createdAt, updatedAt }
```
Passwords are NOT stored here (they live in Better Auth's `account`).

## categories
```ts
{ _id, name /*unique*/, slug /*unique*/, description, image, isActive, createdAt, updatedAt }
```

## listings
```ts
{ _id, title, description, images: {url, publicId}[] /*1-6*/, price: number /*int BDT > 0*/,
  categoryId, condition: "new"|"like-new"|"used"|"refurbished", location: string, sellerId,
  status: "pending"|"approved"|"rejected"|"sold"|"suspended",   // [decision] see below
  rejectionReason?, approvedAt?, isFeatured: boolean, views: number,
  deletedAt?: Date /*soft delete*/, createdAt, updatedAt }
```
- [decision] The brief lists both `approved` and `active`. Store `approved`; the UI labels it "Active".
- [decision] `suspended` = hidden because the seller is suspended/banned. Restored to `approved` on reinstatement.
- Public queries always filter `status: "approved", deletedAt: null`.

## orders
```ts
{ _id, orderNumber /*unique, e.g. BCH-20261218-A1B2C3*/, buyerId, sellerId, listingId,
  listingSnapshot: { title, image, price, condition },   // [decision] keeps history if listing is deleted/edited
  amount: number /*copied from listing.price on the server at creation*/,
  status: "pending"|"confirmed"|"shipped"|"delivered"|"cancelled"|"refunded",
  paymentStatus: "unpaid"|"paid"|"failed"|"refunded",
  shippingAddress: { name, phone, address, city },
  timeline: { status, at: Date, by: ObjectId }[],
  refundRequest?: { reason, status: "requested"|"approved"|"rejected", requestedAt, resolvedAt?, resolvedBy? },  // [decision]
  createdAt, updatedAt }
```

## payments
```ts
{ _id, orderId, buyerId, sellerId, transactionId /*unique, generated: TXN-<ts>-<rand>*/,
  gatewayRef? /*Stripe session id or SSLCommerz val_id*/, amount, currency, method,
  status: "pending"|"paid"|"failed"|"refunded",
  gatewayResponse /*sanitized: no secrets/card data*/, createdAt, updatedAt }
```

## reviews
```ts
{ _id, orderId /*unique*/, reviewerId, sellerId, listingId, rating: 1-5, comment, createdAt }
```
After create/delete, recompute `users.ratingAvg/ratingCount` for that seller.

## sellerApplications
```ts
{ _id, userId, businessName, businessDescription, nidOrDocument: {url, publicId},
  status: "pending"|"approved"|"rejected", rejectionReason?, reviewedBy?, reviewedAt?, createdAt }
```
The brief says "8 collections" but defines 7; the 8th is `notifications` below.

## notifications
```ts
{ _id, userId, type, title, message, link?, isRead: boolean, createdAt }
```
`type` values: see `domain/BUSINESS_RULES.md` (Notifications).

## Indexes (create all in one `ensureIndexes()` on startup)
| Collection | Index | Purpose |
|---|---|---|
| users | `{email:1}` unique | unique email |
| users | `{role:1, sellerStatus:1}` | admin seller filters |
| users | `{name:"text", email:"text"}` or regex on name/email | admin search |
| categories | `{slug:1}` unique, `{name:1}` unique | |
| listings | text index on `title`(weight 5), `description`(1) | search |
| listings | `{status:1, categoryId:1, price:1}` | browse filters |
| listings | `{status:1, createdAt:-1}`, `{status:1, views:-1}` | newest / popular |
| listings | `{sellerId:1, status:1}` | seller dashboard |
| listings | `{isFeatured:1, status:1}` | home page |
| orders | `{orderNumber:1}` unique | |
| orders | `{listingId:1}` unique, partial `{paymentStatus:"paid"}` | one paid order per listing |
| orders | `{buyerId:1, createdAt:-1}`, `{sellerId:1, status:1}` | dashboards |
| payments | `{transactionId:1}` unique | |
| payments | `{orderId:1}` unique, partial `{status:"paid"}` | one paid payment per order |
| payments | `{gatewayRef:1}` unique, sparse | idempotent callbacks |
| reviews | `{orderId:1}` unique | one review per order |
| reviews | `{sellerId:1, createdAt:-1}` | seller page |
| sellerApplications | `{userId:1}` unique, partial `{status:"pending"}` | one pending application |
| notifications | `{userId:1, isRead:1, createdAt:-1}` | bell/list |

## Transactions (Atlas replica set required)
**Payment success** (idempotent; a repeated callback/webhook changes nothing):
1. Re-read payment + order. If payment already `paid`, stop.
2. payment -> `paid`; order -> `confirmed` + `paymentStatus: "paid"` + timeline entry.
3. listing `approved` -> `sold`.
4. Cancel other unpaid orders for the same listing.
5. Insert notifications (buyer: payment success; seller: order placed).

**Seller application approve**: application -> approved; user `role: "seller"`, `sellerStatus: "approved"`; notification.
**Refund approve**: payment -> refunded; order -> refunded + `paymentStatus: "refunded"`; listing back to `approved` only if the order was not delivered; notifications.

## Soft delete and history
- Listing delete: no orders ever -> hard delete; otherwise set `deletedAt` (orders keep `listingSnapshot`).
- Never cascade-delete orders, payments or reviews.

## Seed script (`api/src/scripts/seed.ts`)
One admin (credentials in env), 6+ categories (Electronics, Furniture, Vehicles, Books, Fashion, Home Appliances), a few approved sellers, 25+ approved listings (enough for 2+ pages), sample orders and reviews for testimonials.
