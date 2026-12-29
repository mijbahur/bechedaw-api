# AGENTS.md – api (Express + TypeScript + MongoDB)

Also follow the workspace rules in `../AGENTS.md` if present. Key ones are repeated below.

## Commands
Use only scripts that exist in `package.json`. Do not invent commands. Run the narrowest check (typecheck/one test) after a change.

## Docs (read only the section you need)
`docs/DATABASE_DESIGN.md` (schemas, indexes, transactions), `docs/API_DESIGN.md` (endpoints, validation, payment flow, stats), `docs/BUSINESS_RULES.md` (state machines, permissions, notifications). They override the original brief. If a doc is silent, ask one short question.

## Token discipline
- Read only the files you will change plus their direct imports. Use grep, not full reads.
- Small diffs, not full-file rewrites. Short plan, then code. No long explanations.

## Structure (modular)
Use plural domain module directories, such as `categories` and `listings`. Each module uses `<module>.<layer>.ts` files: `.model.ts`, `.route.ts`, `.controller.ts`, `.service.ts`, and `.repository.ts`.
Modules: identity, sellers, categories, listings, orders, payments, reviews, notifications, analytics, ai, uploads, admin.
Flow: route -> controller -> service -> repository. Validate request input without Zod before using it.

The current implementation map is in `../docs/PROJECT_CONTEXT.md`. Implemented module directories are `analytics`, `categories`, `listings`, `orders`, `payment` (singular), `reviews`, `seller-applications`, and `uploads`; check `src/routes/index.ts` and each module's route file before assuming a documented endpoint exists. Dashboard summary queries belong in `modules/analytics/analytics.repository.ts`.
- Controllers are thin: parse, call one service, respond.
- Services hold business rules and ownership checks.
- MongoDB access only in repositories. No provider SDK calls outside `config/` or an adapter.

## Reuse first
Shared code lives in `src/shared/` and `src/middleware/`. Check there before writing anything new:
- `ApiError`, `asyncHandler`, central `errorHandler`
- `paginate()` / query-builder helpers (one implementation used by every list endpoint)
- `toObjectId()`, response helpers, `notify(userId, type, ...)`
- Generic repository helpers (find-by-id, soft-delete, paginated find) instead of copy-pasting CRUD
- Define each module's data interfaces in its `.model.ts`; avoid duplicating types
Admin routes are thin and call the owning module's service. Do not re-implement logic in `admin/`.

## Auth and authorization
- Better Auth owns `/api/auth/*`. Everything else is mounted under `/api`.
- Verify the Bearer JWT against JWKS, then load `role`, `sellerStatus`, `isBanned` from the DB on every request. Never trust the role claim in the token.
- Middleware order: `requireAuth` -> `loadUser` (blocks banned) -> `requireRole` -> `requireApprovedSeller` -> request validation.
- Ownership is checked in services (`order.buyerId === user.id`, etc.). Another user's resource returns 403/404.
- `role`, `sellerStatus` and `isBanned` are never accepted from request input; Better Auth `input: false` + a create hook set them.

## Data and queries
- Search, filter, sort, pagination and all dashboard stats are Mongo queries/aggregations ($match, $group, $lookup, $sort), never computed in JS.
- Money: integer BDT. `amount` is always read from the DB listing, never from the client.
- Unique/partial indexes enforce the rules (one paid payment per order, one paid order per listing, one review per order, one pending application per user). Create them in a single `ensureIndexes()`.
- Order and listing snapshots keep history when a listing is soft-deleted.

## Payments
- Mark paid only after server-side gateway verification. The browser redirect alone is never proof.
- Success runs in ONE Mongo transaction (payment paid, order confirmed+paid, listing sold, notifications) and is idempotent: duplicate webhook = no-op.
- Webhook route uses the raw body and signature check, no user auth.

## AI assistant
- Gemini key only in backend env. All AI calls go through `/api/ai/chat`, rate-limited.
- Use one tool, `searchListings`, that queries Mongo. Send the model safe fields only (id, title, price, condition, location, category, short description). Never seller email/phone. The endpoint is `/api/ai/chat`.

## Rules
- Env vars are validated in `config/env.ts`. No `process.env` elsewhere.
- No stack traces in responses. Return `{ error: { code, message } }`.
- Ask before adding a dependency or changing an approved schema.
