# Business rules

Roles: **admin**, **user** (buyer), **seller**. A seller is fully active only when `sellerStatus = approved`; sellers can also buy. Decisions that fix gaps in the original brief are marked **[decision]**.

## Permission matrix
| Capability | Visitor | User | Seller (pending/rejected/suspended) | Seller (approved) | Admin |
|---|---|---|---|---|---|
| Browse, search, view listings | yes | yes | yes | yes | yes |
| Buy, pay, cancel own unpaid order | no | yes | yes | yes (not own listing) | no |
| Mark delivered, review, request refund | no | yes | yes | yes | no |
| Apply to become seller | no | yes | reapply if rejected | no | no |
| Create/edit/delete listings, ship orders | no | no | no | yes | no |
| Approve/reject sellers and listings, manage users/categories/orders/reviews | no | no | no | no | yes |

## Seller lifecycle
- Sign up with "Sell": `role=seller`, `sellerStatus=pending`. They can log in and see a status page with the application form; no seller APIs.
- Existing user applies (Become a Seller): application `pending`; role stays `user` until approved.
- Approve: `role=seller`, `sellerStatus=approved`, notify.
- Reject: application `rejected` with reason, notify. Existing user stays `user`; a sign-up seller gets `sellerStatus=rejected`. Either may submit a new application.
- Admin promote: user -> `seller` + `approved` directly.
- Suspend/ban: `sellerStatus=suspended` (or `isBanned`). Their approved listings become `suspended` (hidden); reinstating restores them. Open paid orders still finish normally.
- **[decision]** Banned users: sessions revoked, `loadUser` returns 403 on every request.

## Listing lifecycle
`pending` -> `approved` | `rejected`; `approved` -> `sold` (on payment) or `suspended` (seller suspended/banned); `suspended` -> `approved`.
- Create: always `pending`. Only `approved` + not deleted is public.
- Admin approve/reject (reason required on reject); notify seller.
- Admin may feature/unfeature approved listings.
- **[decision] Edit lock:** `sold` listings cannot be edited. Editing title, description, price, category, condition or images on an `approved` listing sets it back to `pending` for re-approval; location-only/minor edits keep status. Rejected listings can be edited and resubmitted (-> `pending`).
- **[decision] Delete:** blocked while any order for it is `confirmed` or `shipped`. No orders ever -> hard delete. Otherwise soft delete (`deletedAt`); orders keep `listingSnapshot`.
- Admin removal follows the same soft-delete rule; notify seller.
- A seller cannot buy their own listing.

## Order lifecycle
`pending` -> `confirmed` (payment success) -> `shipped` -> `delivered`; `pending` -> `cancelled`; paid orders -> `refunded`.
| Transition | Who | Preconditions | Side effects |
|---|---|---|---|
| create `pending/unpaid` | buyer | listing approved, not own, no paid order exists | amount + snapshot copied from DB |
| `pending` -> `cancelled` | buyer (or auto) | unpaid | timeline |
| `pending` -> `confirmed` | system | verified payment | see DB doc transaction; notify buyer + seller |
| `confirmed` -> `shipped` | seller of the order | paid | notify buyer |
| `shipped` -> `delivered` | **buyer only** | shipped | enables review; notify seller |
| paid -> `refunded` | admin | approved refund request | payment refunded, listing relisted if not delivered |
- **[decision]** Only the buyer sets `delivered`. The brief mentions sellers marking delivered too, but that would let sellers unlock reviews themselves.
- **[decision]** Unpaid pending orders expire after 30 minutes (checked lazily on read/checkout and by cancellation when another order is paid).
- Several buyers may hold unpaid orders for one listing; the first verified payment wins and the rest are cancelled.
- Every transition appends to `order.timeline`.

## Payment rules
- Status: `pending` -> `paid` | `failed`; `paid` -> `refunded`. Order status and payment status are separate fields.
- Amount always read from the DB; the client never sends price.
- No checkout for cancelled/invalid orders, non-approved listings, or orders already paid.
- One paid payment per order, one paid order per listing (unique partial indexes + idempotent handler).
- Mark paid only after server-side verification with the gateway.
- Each payment has a unique generated `transactionId`.

## Refunds
- Buyer requests a refund on a paid order (confirmed/shipped/delivered) with a reason; only one open request per order.
- Admin approves or rejects. Approve -> gateway refund -> payment and order `refunded`. Reject -> request `rejected`, order unchanged. Notify the buyer either way.

## Reviews
- Buyer of a `delivered` order only, once per order, rating 1-5 + comment.
- Updates the seller's `ratingAvg/ratingCount`. Admin can remove abusive reviews (recompute rating).
- Refunded orders cannot be reviewed.

## Wishlist
Add/remove listings (idempotent). Unapproved or deleted listings disappear from the wishlist view.

## Notifications
| Type | Recipient | Trigger |
|---|---|---|
| `listing_approved` / `listing_rejected` | seller | admin decision |
| `seller_approved` / `seller_rejected` | user | admin decision on application |
| `order_placed` | seller | payment success |
| `payment_success` | buyer | payment success |
| `order_shipped` | buyer | seller ships |
| `order_delivered` | seller | buyer confirms |
| `refund_requested` | admin | buyer requests refund |
| `refund_approved` / `refund_rejected` | buyer | admin decision |
Create notifications through the single `notify()` helper. Also show a toast in the UI when the action completes.

## Abuse prevention
- Never accept `role`, `sellerStatus`, `isBanned`, `amount`, `status`, `sellerId`, `buyerId` from request bodies.
- Check ownership on every `:id` route. Pending sellers cannot reach seller APIs even with a valid token.
- Prevent duplicate payments, duplicate reviews, duplicate applications, and category deletion while listings exist.
- Admins cannot ban or demote themselves or other admins.

## AI assistant
Recommends only listings returned by the search tool. Never states prices/availability from memory. If nothing matches, says so and suggests categories or broader filters. Never exposes seller contact data.
