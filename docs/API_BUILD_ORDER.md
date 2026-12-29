# API build order

Application routes are under `/api` (for example, `GET /api/categories`). Better Auth routes are under `/api/auth`, and health is `GET /health`. This is the original build plan, not a current completion tracker; unchecked items do not mean the route is absent. Check the source router/module and [`../../docs/PROJECT_CONTEXT.md`](../../docs/PROJECT_CONTEXT.md) for the current implementation map before starting work.

Access: **P** public, **U** any logged-in user, **B** buyer, **S** approved seller, **A** admin.
Details for each route (query params, validation, responses) are in `API_DESIGN.md`. Business rules are in `BUSINESS_RULES.md`.

## Rules for the build
- Fixed paths must be registered before `/:id` routes (`/listings/featured`, `/orders/my`, `/notifications/read-all`, `/reviews/testimonials`), or the word is read as an id.
- Better Auth serves routes 2-7. You configure it; you do not write those handlers.
- The Stripe webhook needs the raw body, so mount it before `express.json()`. The Better Auth handler also goes before `express.json()`.
- Per module: model, repository, service, controller, route, test, commit.
- The frontend can start after Phase 6 (auth, categories and listings are enough for navbar, login, home and browse).
- Use manual runtime validation (no Zod). Configure security headers explicitly (no Helmet).

## Phase 1: foundation
Before adding route features:
- [ ] Load and validate required environment variables; do not read `process.env` elsewhere.
- [ ] Connect to MongoDB before starting the HTTP listener; fail startup clearly if the connection fails.
- [ ] Add shared not-found/error handling and consistent `{ data }` / `{ error }` responses.
- [ ] Add manual runtime request validation, auth/JWKS verification, and middleware that loads role, seller status, and ban status from MongoDB.
- [ ] Configure explicit security headers and request body limits.

- [ ] 1. `GET /health` (P, outside `/api`; reports readiness only after MongoDB connects)
- [ ] 2. `POST /api/auth/sign-up/email` (P)
- [ ] 3. `POST /api/auth/sign-in/email` (P)
- [ ] 4. `GET /api/auth/get-session` (U)
- [ ] 5. `GET /api/auth/token` (U, issues the JWT)
- [ ] 6. `GET /api/auth/jwks` (P)
- [ ] 7. `POST /api/auth/sign-out` (U)

## Phase 2: categories
- [ ] 8. `GET /categories` (P, active only, includes `listingCount`)
- [ ] 9. `GET /admin/categories` (A, includes inactive)
- [ ] 10. `POST /admin/categories` (A)
- [ ] 11. `PATCH /admin/categories/:id` (A)
- [ ] 12. `DELETE /admin/categories/:id` (A; add the "has listings" 409 guard in Phase 6)

## Phase 3: profile
- [ ] 13. `GET /me` (U)
- [ ] 14. `PATCH /me` (U)

## Phase 4: notifications
Build before approvals, because approvals send notifications.
- [ ] 15. `GET /notifications` (U)
- [ ] 16. `PATCH /notifications/read-all` (U)
- [ ] 17. `PATCH /notifications/:id/read` (U)

## Phase 5: seller applications and user management
Before integrating application-document uploads, implement `POST /uploads/sign` (listed in Phase 7). It is also required before integrating listing image uploads in Phase 6.
- [ ] 18. `POST /seller-applications` (U)
- [ ] 19. `GET /seller-applications/me` (U)
- [ ] 20. `GET /admin/seller-applications` (A)
- [ ] 21. `GET /admin/seller-applications/:id` (A)
- [ ] 22. `PATCH /admin/seller-applications/:id/approve` (A)
- [ ] 23. `PATCH /admin/seller-applications/:id/reject` (A)
- [ ] 24. `GET /admin/sellers` (A)
- [ ] 25. `PATCH /admin/sellers/:id/suspend` (A)
- [ ] 26. `GET /admin/users` (A)
- [ ] 27. `GET /admin/users/:id` (A; add their orders in Phase 9)
- [ ] 28. `PATCH /admin/users/:id/ban` (A)
- [ ] 29. `PATCH /admin/users/:id/promote` (A)

## Phase 6: listings
Build create and approve first, so approved listings exist before the public routes have anything to return. Implement `POST /uploads/sign` (Phase 7) before integrating listing image uploads.
- [ ] 30. `POST /listings` (S, saved as `pending`)
- [ ] 31. `GET /seller/listings` (S)
- [ ] 32. `PATCH /listings/:id` (S, edit-lock rules)
- [ ] 33. `DELETE /listings/:id` (S, hard or soft delete)
- [ ] 34. `GET /admin/listings` (A)
- [ ] 35. `PATCH /admin/listings/:id/approve` (A)
- [ ] 36. `PATCH /admin/listings/:id/reject` (A)
- [ ] 37. `PATCH /admin/listings/:id/feature` (A)
- [ ] 38. `DELETE /admin/listings/:id` (A)
- [ ] 39. `GET /listings` (P, search, filter, sort, paginate)
- [ ] 40. `GET /listings/featured` (P, register before `/listings/:id`)
- [ ] 41. `GET /listings/:id` (P, counts views)
- [ ] 42. `GET /categories/popular` (P, aggregation)
- [ ] 43. `GET /sellers/:id` (P)
- [ ] 44. `GET /admin/sellers/:id/listings` (A)

## Phase 7: uploads
- [ ] 45. `POST /uploads/sign` (U)

## Phase 8: wishlist
- [ ] 46. `GET /me/wishlist` (U)
- [ ] 47. `PUT /me/wishlist/:listingId` (U)
- [ ] 48. `DELETE /me/wishlist/:listingId` (U)

## Phase 9: orders
- [ ] 49. `POST /orders` (B, price from the DB)
- [ ] 50. `GET /orders/my` (B, register before `/orders/:id`)
- [ ] 51. `GET /orders/:id` (B, S or A, ownership checked)
- [ ] 52. `PATCH /orders/:id/cancel` (B)
- [ ] 53. `PATCH /orders/:id/ship` (S)
- [ ] 54. `PATCH /orders/:id/deliver` (B, buyer only)
- [ ] 55. `GET /seller/sales` (S)

## Phase 10: payments
- [ ] 56. `POST /payments/checkout` (B)
- [ ] 57. `GET /payments/callback` (P, gateway return, verifies server-side)
- [ ] 58. `POST /payments/webhook` (P, raw body, mount before `express.json()`)
- [ ] 59. `GET /payments/my` (B)
- [ ] 60. `GET /seller/payments` (S)

## Phase 11: reviews
- [ ] 61. `POST /reviews` (B, delivered orders only, once per order)
- [ ] 62. `GET /reviews/my` (B)
- [ ] 63. `GET /reviews` (P, `?sellerId=` or `?listingId=`)
- [ ] 64. `GET /reviews/testimonials` (P)

## Phase 12: refunds and the rest of admin
- [ ] 65. `POST /orders/:id/refund-request` (B)
- [ ] 66. `GET /admin/orders` (A)
- [ ] 67. `GET /admin/orders/:id` (A)
- [ ] 68. `PATCH /admin/orders/:id/refund` (A)
- [ ] 69. `GET /admin/transactions` (A)
- [ ] 70. `GET /admin/transactions/summary` (A)
- [ ] 71. `GET /admin/reviews` (A)
- [ ] 72. `DELETE /admin/reviews/:id` (A)
- [ ] 73. `GET /admin/sellers/:id/sales` (A)

## Phase 13: dashboards
Aggregation pipelines. They need real orders and payments to test.
- [ ] 74. `GET /dashboard/user` (B)
- [ ] 75. `GET /dashboard/seller` (S)
- [ ] 76. `GET /dashboard/admin` (A)

## Phase 14: AI assistant
- [ ] 77. `POST /ai/chat` (P, rate limited, reuses the listing search service)

## Phase 15: optional
- [ ] 78. `POST /contact` (P)
- [ ] 79. `GET /orders/:id/receipt` (B, PDF receipt)

## Commit checkpoints
One commit per phase, or per module inside the larger phases. Target: 12+ server commits.

| After | Suggested commit message |
|---|---|
| Phase 1 | `feat: better-auth with user roles and jwt middleware` |
| Phase 2 | `feat: categories module` |
| Phase 3 | `feat: profile endpoints` |
| Phase 4 | `feat: notifications module` |
| Phase 5 | `feat: seller applications and user management` |
| Phase 6 | `feat: listings with search and moderation` |
| Phase 7-8 | `feat: image upload signing` / `feat: wishlist` |
| Phase 9 | `feat: orders with status flow` |
| Phase 10 | `feat: stripe payments with idempotent callback` |
| Phase 11 | `feat: reviews and seller ratings` |
| Phase 12 | `feat: refunds and admin order management` |
| Phase 13 | `feat: dashboard analytics with aggregation pipelines` |
| Phase 14 | `feat: gemini shopping assistant` |
