# LastCall — Local Food Surplus Marketplace

![Next.js 16](https://img.shields.io/badge/Next.js-16.5-173F35?style=for-the-badge&logo=next.js&logoColor=white)
![NestJS 12](https://img.shields.io/badge/NestJS-12-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-336791?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma 6](https://img.shields.io/badge/Prisma-6.19-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)

> **Save good food. Pay less. Support local kitchens.**
>
> **LastCall** is a full-stack food surplus marketplace built for Turkey that connects local bakeries, cafés, restaurants, pâtisseries, and grocers with customers who want to rescue fresh unsold food at **40–65% off** instead of letting it go to waste.

Customers reserve surplus baskets online with **zero booking fees**, receive an instant unique pickup code (`LC-XXXXXX`), and pay directly in **Turkish Lira (₺ TRY)** at the counter during the scheduled pickup window. Every offer, inventory count, business profile, and reservation is stored in **PostgreSQL** via **Prisma ORM** and served live through the **NestJS REST API**.

---

## Visual Tour of the Website

### 1. Public Marketplace Homepage
Live hero metrics (`Live avg. savings`, `Active offers now`, `Local partners`), instant search by offer or city, popular food categories, and live database-backed featured surplus offers.

![LastCall Public Homepage](docs/screenshots/01-homepage.png)

### 2. Explore Surplus Food Marketplace (`/offers`)
Real-time discovery powered by `GET /api/v1/offers` with search, category filter chips (`Bakery`, `Meals`, `Pastries`, `Groceries`, `Other`), location filtering, maximum TRY (₺) price cap, in-stock filter, sorting, and pagination.

![LastCall Explore Surplus Offers](docs/screenshots/05-explore-marketplace.png)

### 3. Offer Details & Instant Reservation (`/offers/[id]`)
Full offer breakdown, partner business profile, exact TRY (₺) discount calculation, pickup time window, live basket availability, quantity selector, and instant `LC-XXXXXX` pickup code confirmation.

![LastCall Offer Details](docs/screenshots/06-offer-details.png)

### 4. Secure Authentication & Account Onboarding (`/login` & `/register`)
HttpOnly JWT cookie authentication (`lastcall_token`) with timing-safe `scrypt` password verification, quick access to bootstrapped partner kitchens, and open registration to create your own Customer or Partner account.

![LastCall Login Page](docs/screenshots/02-login-demo.png)

### 5. Customer Dashboard — Active Pickup Codes & History (`/dashboard`)
Overview metrics (active pickups, collected orders, estimated TRY (₺) saved), copyable monospace pickup codes, self-service cancellation with automatic stock restoration, and order history.

![LastCall Customer Dashboard](docs/screenshots/07-customer-dashboard.png)

### 6. Partner Studio — Live Offers & Operations (`/partner`)
Dedicated deep-forest business management interface for partners to publish, edit, pause, or archive offers, track recovered TRY (₺) revenue, verify customer pickup codes, and manage their business profile.

![LastCall Partner Studio](docs/screenshots/04-partner-studio.png)

### 7. Create & Edit Surplus Offers (`/partner/offers/new`)
Guided offer creation form with **direct PC image upload** (client-side optimized) or image URL input, live TRY-to-kuruş conversion (`1 ₺ = 100 kuruş`), automatic discount calculation, live marketplace card preview, and **Publish** vs **Save as Draft** controls.

![LastCall Create Surplus Offer](docs/screenshots/03-create-offer.png)

### 8. Interactive Swagger / OpenAPI Documentation (`/api/docs`)
Self-documented REST API supporting cookie and bearer authorization testing directly from the browser.

![LastCall Swagger OpenAPI Docs](docs/screenshots/08-swagger-api.png)

---

## Automatic Post-Init SQL Partner Bootstrap & Accounts

Instead of relying on an external `seed.mjs` script file, LastCall runs **idempotent SQL initialization** automatically right after PostgreSQL migrations succeed via [back/src/prisma/database-bootstrap.service.ts](back/src/prisma/database-bootstrap.service.ts) (`OnApplicationBootstrap`, controlled by `DB_BOOTSTRAP_PARTNERS=true` and automatically skipped during test runs).

- **Partners & initial offers** are inserted directly into PostgreSQL with `INSERT ... ON CONFLICT DO NOTHING` / `WHERE NOT EXISTS`, so existing partner edits, custom offers, and user data are **never overwritten or duplicated** on restart.
- **No pre-made Customer accounts** are created: you register your own **Customer** account via `/register`, and you can also register your own **Partner** business via `/register?role=PARTNER` and upload your own storefront & food photos directly from your PC (or paste any URL).

### Bootstrapped Partner Accounts (Password: `DemoPass123!`)

| Business Name | City | Partner Email | Category Highlights |
|---------------|------|---------------|---------------------|
| **Altın Fırın** | Istanbul | `bakery@demo.lastcall.com.tr` | *Simit & Poğaça Morning Box* (`₺130.00`), *Village Bread & Pide Bundle* (`₺90.00`), *Mixed Bakery Surprise Box* (`₺165.00`), *Evening Pastry Selection* (`₺145.00`) |
| **Karaköy Ev Yemekleri** | Istanbul | `kitchen@demo.lastcall.com.tr` | *Home-Style Dinner Box* (`₺210.00`), *Mantı & Meze Evening Pack* (`₺190.00`) |
| **Alsancak Baklava & Tatlı Evi** | Izmir | `patisserie@demo.lastcall.com.tr` | *Pistachio Baklava Tasting Box (500 g)* (`₺250.00`), *Künefe & Sütlaç Dessert Duo* (`₺155.00`) |
| **Anadolu Organik Pazar** | Ankara | `market@demo.lastcall.com.tr` | *Seasonal Produce Rescue Crate (4 kg)* (`₺130.00`), *Ezine Cheese, Olives & Deli Surprise Bag* (`₺195.00`) |

### Recommended Live Walkthrough

1. **Create your own Customer account**: Open http://localhost:3000/register, select **Customer Account**, register, browse all SQL-bootstrapped partner offers on `/offers`, reserve a basket to receive an instant `LC-XXXXXX` pickup code, and manage or cancel it on `/dashboard`.
2. **Create your own Partner business & upload your own food offers**: Open http://localhost:3000/register?role=PARTNER, register your own bakery/restaurant with an uploaded storefront image from your PC, open **Partner Studio** (`/partner`), and click **Create Surplus Offer** to publish your own custom dish with your own image, title, TRY (₺) price, quantity, and pickup window.
3. **Or sign into an existing bootstrapped Partner**: Use `/login` to test `bakery@demo.lastcall.com.tr` (`Altın Fırın`) with `DemoPass123!` and inspect incoming customer reservations and pickup confirmations.

---

## System Architecture

```mermaid
flowchart LR
    Browser["Browser (Customer / Partner)"]
    Front["Next.js 16 Frontend\nPort 3000 (App Router + Tailwind v4)"]
    Back["NestJS 12 REST API\nPort 3001 (JWT HttpOnly + Swagger)"]
    DB[("PostgreSQL 17\nPort 5432 (Prisma ORM + Volume)")]

    Browser -- "HTTP / UI (localhost:3000)" --> Front
    Browser -- "REST API + HttpOnly Cookie\n(localhost:3001/api/v1)" --> Back
    Front -- "Internal SSR Calls\n(http://backend:3001)" --> Back
    Back -- "Prisma Transactions\n(kuruş & atomic stock)" --> DB
```

### Technology Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | Next.js 16.5 (App Router, Cache Components, Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide Icons |
| **Backend** | NestJS 12 (ESM), TypeScript 6, `class-validator`, `class-transformer`, `@nestjs/jwt`, `@nestjs/swagger` |
| **Database** | PostgreSQL 17, Prisma ORM 6 (committed SQL migrations + idempotent non-destructive seed) |
| **Security** | HttpOnly `SameSite=Lax` JWT cookies (zero `localStorage` tokens), timing-safe `scrypt` password hashing, role & ownership guards, public `ADMIN` registration blocked |
| **Concurrency** | Prisma `$transaction` + atomic conditional `UPDATE ... WHERE availableQuantity >= qty` preventing overselling, double cancellation, and double pickup |
| **Containerization** | Multi-stage `node:24-bookworm-slim` Dockerfiles, Docker Compose, named PostgreSQL volume (`lastcall_pgdata`), service health checks |
| **Logging** | NestJS 12 structured JSON stdout logging with `X-Request-Id` correlation and sensitive field redaction (ready for future Prometheus / Grafana / Loki integration) |

---

## Project Structure

```text
project/
├── docs/
│   └── screenshots/                # Live website screenshots embedded in README
├── design-system/
│   └── lastcall/
│       └── MASTER.md               # UI/UX Pro Max design system tokens & WCAG rules
├── front/                          # Next.js 16 App Router frontend
│   ├── app/                        # /, /offers, /offers/[id], /login, /register, /dashboard, /partner/*
│   ├── components/                 # Layout, UI primitives, offers, reservations, live hero stats
│   ├── context/                    # AuthProvider (HttpOnly cookie session state)
│   ├── lib/                        # API client, live sync bus, centralized copy, TRY formatters, types
│   ├── Dockerfile
│   └── package.json
├── back/                           # NestJS 12 REST API backend
│   ├── prisma/
│   │   ├── schema.prisma           # User, Business, Offer, Reservation models & enums
│   │   ├── initial-partners.json   # Initial partner businesses & offers loaded by DatabaseBootstrapService
│   │   └── migrations/             # Committed SQL migrations
│   ├── scripts/
│   │   └── local-pg.mjs            # Optional local embedded PostgreSQL 17 helper
│   ├── src/
│   │   ├── auth/                   # Register, login, logout, /me, PasswordService
│   │   ├── businesses/             # Business profile, cities, partner dashboard stats
│   │   ├── offers/                 # Public discovery, filtering, pagination, partner CRUD & status
│   │   ├── reservations/           # Transactional reservations, pickup codes, cancel & pickup flows
│   │   ├── health/                 # GET /health (DB liveness probe)
│   │   ├── prisma/                 # Singleton PrismaService + SQL DatabaseBootstrapService
│   │   └── common/                 # Guards, decorators, IsImageSource validator, JSON logger
│   ├── test/                       # Supertest E2E & concurrency test suite (PostgreSQL 17)
│   ├── Dockerfile
│   ├── docker-entrypoint.sh        # Runs migrations before starting NestJS API
│   └── package.json
├── docker-compose.yml
├── .env.example
├── .gitignore
├── .gitattributes
└── README.md
```

---

## Getting Started with Docker Compose (Recommended)

### Prerequisites
- Docker Desktop / Docker Engine with Docker Compose v2

### 1. Configure Environment Variables
```bash
cp .env.example .env
```
*(Update `POSTGRES_PASSWORD` and `JWT_SECRET` in `.env` as needed; `.env` is excluded from Git by `.gitignore`.)*

### 2. Build and Start All Services
```bash
docker compose up --build -d
```
On startup, the backend container automatically:
1. Waits until `lastcall-postgres` reports `healthy`.
2. Applies committed Prisma migrations (`npx prisma migrate deploy`).
3. Starts the NestJS API on port `3001`, where `DatabaseBootstrapService` reads `back/prisma/initial-partners.json` and runs idempotent SQL (`INSERT ... ON CONFLICT DO NOTHING`) to ensure initial partner businesses and offers exist in PostgreSQL (without creating fake customers or overwriting user data), followed by the Next.js frontend on port `3000`.

### 3. Access the Running Application
| Service | URL |
|---------|-----|
| **Frontend Marketplace** | http://localhost:3000 |
| **Backend REST API** | http://localhost:3001/api/v1 |
| **Swagger / OpenAPI Docs** | http://localhost:3001/api/docs |
| **Health Check** | http://localhost:3001/health |

### Useful Docker Commands
```bash
# View container health status
docker compose ps

# Follow structured JSON backend logs
docker compose logs -f backend

# Restart containers while preserving PostgreSQL volume & all user data
docker compose restart

# Stop containers (preserves lastcall_pgdata volume)
docker compose down
```

---

## Local Development (Without Docker)

### Prerequisites
- Node.js `>= 22` (tested on Node `24.18+`), npm `>= 10`
- PostgreSQL `17` (or use the bundled `npm run db:local` script in `back/`)

```bash
# 1. Install dependencies
cd back && npm install
cd ../front && npm install

# 2. Copy environment file at repository root
cp .env.example .env

# 3. (Optional) Start embedded PostgreSQL 17 if no local Postgres is running
cd back && npm run db:local

# 4. Generate Prisma client and apply migrations
cd back
npm run prisma:generate
npm run prisma:migrate:deploy

# 5. Start NestJS backend (port 3001 — automatically bootstraps initial partners via SQL)
npm run start:dev

# 6. In a new terminal, start Next.js frontend (port 3000)
cd front && npm run dev
```

---

## Environment Variables Reference

| Variable | Description | Example / Default |
|----------|-------------|-------------------|
| `POSTGRES_USER` | PostgreSQL username | `lastcall` |
| `POSTGRES_PASSWORD` | PostgreSQL password (stored only in `.env`) | `change_this_local_db_password` |
| `POSTGRES_DB` | PostgreSQL database name | `lastcall_db` |
| `POSTGRES_PORT` | Host port mapped to PostgreSQL | `5432` |
| `DATABASE_URL` | PostgreSQL connection string for local Prisma/NestJS | `postgresql://lastcall:...@localhost:5432/lastcall_db?schema=public` |
| `PORT` / `BACKEND_PORT` | NestJS API listen port | `3001` |
| `JWT_SECRET` | Secret signing key for JWT auth cookies (`>= 32` chars) | *(set in `.env`)* |
| `JWT_EXPIRES_IN` | Session JWT lifetime | `7d` |
| `COOKIE_SECURE` | Set `true` behind HTTPS/TLS; `false` on local HTTP | `false` |
| `FRONTEND_URL` | Allowed CORS origin(s) for browser credentials | `http://localhost:3000` |
| `LOG_FORMAT` | `json` (structured stdout) or `pretty` | `json` |
| `DB_BOOTSTRAP_PARTNERS` | Auto-insert initial partner businesses & offers via SQL after DB init | `true` |
| `FRONTEND_PORT` | Host port mapped to Next.js frontend | `3000` |
| `NEXT_PUBLIC_API_URL` | Browser-accessible API URL | `http://localhost:3001` |
| `INTERNAL_API_URL` | Container-to-container API URL for SSR | `http://backend:3001` (Docker) / `http://localhost:3001` (local) |

---

## REST API Endpoints

Interactive OpenAPI documentation is served at **http://localhost:3001/api/docs**.

| Method | Endpoint | Role / Access | Description |
|--------|----------|---------------|-------------|
| `GET` | `/health` | Public | API & PostgreSQL connectivity health check |
| `POST` | `/api/v1/auth/register` | Public | Register `CUSTOMER` or `PARTNER` (+ business profile); rejects `ADMIN` |
| `POST` | `/api/v1/auth/login` | Public | Authenticate credentials & issue HttpOnly `lastcall_token` cookie |
| `POST` | `/api/v1/auth/logout` | Public | Clear authentication cookie |
| `GET` | `/api/v1/auth/me` | Authenticated | Return current user & associated business profile |
| `GET` | `/api/v1/businesses/cities` | Public | List cities with registered partner businesses |
| `GET` | `/api/v1/businesses/me` | `PARTNER` | Business profile, overview KPIs & recent reservations |
| `PATCH` | `/api/v1/businesses/me` | `PARTNER` | Update partner business profile |
| `GET` | `/api/v1/offers` | Public | Paginated discovery (`search`, `category`, `city`, `maxPriceKurus`, `availableOnly`, `sortBy`) |
| `GET` | `/api/v1/offers/partner/me` | `PARTNER` | List all offers owned by the partner's business |
| `GET` | `/api/v1/offers/:id` | Public | Offer details (drafts restricted to owning partner) |
| `POST` | `/api/v1/offers` | `PARTNER` | Create a new surplus offer (`ACTIVE` or `DRAFT`) |
| `PATCH` | `/api/v1/offers/:id` | `PARTNER` | Edit owned offer with price, pickup window & reserved-stock checks |
| `PATCH` | `/api/v1/offers/:id/status` | `PARTNER` | Publish, pause, archive, or revert owned offer to draft |
| `POST` | `/api/v1/reservations` | `CUSTOMER` | Atomically decrement stock & generate unique `LC-XXXXXX` pickup code |
| `GET` | `/api/v1/reservations/my` | `CUSTOMER` | Retrieve customer's active & historical reservations |
| `GET` | `/api/v1/reservations/partner` | `PARTNER` | Retrieve & search reservations for partner's business |
| `PATCH` | `/api/v1/reservations/:id/status` | Owner | Customer sets `CANCELLED` (restores stock) or Partner sets `PICKED_UP` |

---

## Testing, Linting & Quality Checks

### Backend (`back/`)
```bash
cd back
npm run lint        # Oxlint type-aware static analysis
npm test            # Vitest unit tests (PasswordService, OffersService, ReservationsService, DatabaseBootstrapService, IsImageSource)
npm run test:e2e    # Full Supertest + real PostgreSQL 17 integration & 5-way concurrency test suite
npm run build       # Production TypeScript / NestJS build
```

### Frontend (`front/`)
```bash
cd front
npm run lint        # ESLint 10 + Next.js React 19 rules
npm run build       # Next.js 16 Turbopack + TypeScript production build
```
