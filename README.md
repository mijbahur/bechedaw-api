# Bechedaw.com – API

Express + TypeScript + MongoDB backend for Bechedaw.com, a role-based community marketplace for pre-owned goods (admin, user, seller).

- **Live URL (API):** TBD
- **Client repo:** TBD | **Live site:** TBD

## Current status
This is an initial API scaffold. The categories and listings routes are wired, but their handlers are placeholders. Authentication, validation, database connection, payments, dashboards, and the other marketplace features are not implemented yet.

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
npm run dev
```
The current package scripts do not include a seed script. Environment configuration is not implemented yet.

## Docs
See `docs/` (database design, API design, business rules).

## npm packages
Runtime dependencies currently installed: `express`, `mongodb`. Development dependencies: `@types/express`, `@types/node`, `tsx`, `typescript`. Add packages here when they are actually adopted.
