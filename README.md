# Fatture in Cloud — OAuth2 + Invoices Sync (NestJS + Prisma + MongoDB)

This project implements OAuth 2.0 for Fatture in Cloud and a simple invoices sync pipeline,
storing suppliers, invoices, and invoice items in MongoDB via Prisma.

## Redirect URLs

- Development: `http://localhost:3000/auth/callback`
- Production: `https://fioregroup.it/auth/callback`

Set `BASE_URL` and `OAUTH_REDIRECT_PATH` in `.env` accordingly.

## Quick Start

```bash
cp .env.example .env
# Fill in OAUTH_CLIENT_ID and OAUTH_CLIENT_SECRET and DATABASE_URL
npm install
npm run prisma:generate
npm run prisma:push
npm run start:dev
```

Open:
- `GET /auth/login?company_id=YOUR_COMPANY_ID` to start OAuth
- Fatture in Cloud redirects to `/auth/callback`
- Tokens are stored in `Token` collection keyed by `companyId`

Sync invoices:
- `POST /invoices/sync?company_id=YOUR_COMPANY_ID`

List summaries:
- `GET /invoices/supplier-summary`
- `GET /invoices/all`

> Note: OAuth endpoints (authorize/token) are configurable via env variables so you can adapt if Fatture in Cloud changes paths.
