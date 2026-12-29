# Bechedaw.com – API

Express + TypeScript + MongoDB backend for Bechedaw.com, a role-based community marketplace for pre-owned goods (admin, user, seller).

- **Live URL (API):** TBD
- **Client repo:** TBD | **Live site:** TBD

## Current status
The API currently includes Better Auth, categories, public and seller listing operations, seller applications, uploads, buyer orders and seller sales, SSLCommerz payment processing, reviews, wishlist operations, and user/approved-seller dashboard statistics. Product specs describe additional admin, notification, and AI capabilities; check the registered routes before assuming those are implemented.

## Module structure
`src/server.ts` starts the API. `src/routes/index.ts` mounts `/api` feature routers. Modules live under `src/modules/` and normally use `.route.ts`, `.controller.ts`, `.service.ts`, `.repository.ts`, and `.model.ts` files. Current modules are `analytics`, `categories`, `listings`, `orders`, `payment`, `reviews`, `seller-applications`, `uploads`, and `wishlists`. The `payment` directory is singular. Request flow is route -> controller -> service -> repository; MongoDB access belongs in repositories.

See [`docs/PROJECT_CONTEXT.md`](../docs/PROJECT_CONTEXT.md) for the workspace code map and [`docs/README.md`](../docs/README.md) for the master-spec index. No test credentials are documented in this repository.

## Setup
```bash
npm install
```
In PowerShell, copy the environment template:
```powershell
Copy-Item .env.example .env
```
Set `MONGODB_URI`, `BETTER_AUTH_URL` to the frontend's public origin, and the Google OAuth client credentials. Generate `BETTER_AUTH_SECRET` as a random value of at least 32 characters:
```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```
Then run the API:
```powershell
npm run dev
```
For local development, register `http://localhost:3000/api/auth/callback/google` as the Google OAuth redirect URI. Email registration creates `user` accounts for buyers and `seller` accounts with `sellerStatus: "pending"` for sellers; Google signup creates a `user`. Public registration cannot create admins; provision admin accounts only through trusted administrative tooling.

## Docs
See `docs/` for the API repository's spec copies. The master specs are in the workspace `../docs/`.

## Validation
Use `npm run typecheck` for the API TypeScript check. The current `npm run build` script references a missing `tsconfig.build.json`; do not report an API build as successful until that configuration is restored.

## npm packages
Runtime dependencies include `@better-auth/mongo-adapter`, `better-auth`, `express`, and `mongodb`. Development dependencies include `@types/express`, `@types/node`, `tsx`, and `typescript`.
