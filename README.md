# Bechedaw.com – API

Express + TypeScript + MongoDB backend for Bechedaw.com, a role-based community marketplace for pre-owned goods (admin, user, seller).

- **Live URL (API):** TBD
- **Client repo:** TBD | **Live site:** TBD

## Current status
The API includes Better Auth registration and sign-in with the admin plugin, plus category and listing route scaffolds. Most marketplace features are still being built.

## Module structure
Domain modules live under `src/modules/` using plural names such as `categories` and `listings`. Each module uses matching `.model.ts`, `.route.ts`, `.controller.ts`, `.service.ts`, and `.repository.ts` files. The request flow is route -> controller -> service -> repository.

## Planned features
Role-based access (admin/user/seller), seller approval workflow, moderated listings, advanced search/filter/sort/pagination, orders with verified gateway payments, reviews and seller ratings, notifications, MongoDB aggregation analytics, and the Bechedaw Assistant.

## Test credentials
| Role | Email | Password |
|---|---|---|
| Admin | TBD | TBD |
| Seller (approved) | TBD | TBD |
| User | TBD | TBD |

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
See `docs/` (database design, API design, business rules).

## npm packages
Runtime dependencies include `@better-auth/mongo-adapter`, `better-auth`, `express`, and `mongodb`. Development dependencies include `@types/express`, `@types/node`, `tsx`, and `typescript`.
