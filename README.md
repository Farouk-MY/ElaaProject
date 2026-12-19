# LastCall — Local Food Surplus Marketplace

![Next.js 16](https://img.shields.io/badge/Next.js-16.5-173F35?style=for-the-badge&logo=next.js&logoColor=white)
![NestJS 12](https://img.shields.io/badge/NestJS-12-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-336791?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma 6](https://img.shields.io/badge/Prisma-6.19-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)

> **Save good food. Pay less. Support local kitchens.**
>
> **LastCall** is a full-stack food surplus marketplace built for Tunisia that connects local bakeries, cafés, restaurants, pâtisseries, and grocers with customers who want to rescue fresh unsold food at **40–65% off** instead of letting it go to waste.

Customers reserve surplus baskets online with **zero booking fees**, receive an instant unique pickup code (`LC-XXXXXX`), and pay directly in **Tunisian Dinars (TND)** at the counter during the scheduled pickup window. Every offer, inventory count, business profile, and reservation is stored in **PostgreSQL** via **Prisma ORM** and served live through the **NestJS REST API**.

---

## Visual Tour of the Website

### 1. Public Marketplace Homepage
Live hero metrics (`Live avg. savings`, `Active offers now`, `Local partners`), instant search by offer or city, popular food categories, and live database-backed featured surplus offers.

![LastCall Public Homepage](docs/screenshots/01-homepage.png)

### 2. Explore Surplus Food Marketplace (`/offers`)
Real-time discovery powered by `GET /api/v1/offers` with search, category filter chips (`Bakery`, `Meals`, `Pastries`, `Groceries`, `Other`), location filtering, maximum TND price cap, in-stock filter, sorting, and pagination.

![LastCall Explore Surplus Offers](docs/screenshots/05-explore-marketplace.png)

### 3. Offer Details & Instant Reservation (`/offers/[id]`)
Full offer breakdown, partner business profile, exact TND discount calculation, pickup time window, live basket availability, quantity selector, and instant `LC-XXXXXX` pickup code confirmation.

![LastCall Offer Details](docs/screenshots/06-offer-details.png)

### 4. Secure Authentication & Quick Demo Access (`/login`)
HttpOnly JWT cookie authentication (`lastcall_token`) with timing-safe `scrypt` password verification and one-click autofill for both permanent demo accounts.

![LastCall Login Page with Demo Accounts](docs/screenshots/02-login-demo.png)

### 5. Customer Dashboard — Active Pickup Codes & History (`/dashboard`)
Overview metrics (active pickups, collected orders, estimated TND saved), copyable monospace pickup codes, self-service cancellation with automatic stock restoration, and order history.

![LastCall Customer Dashboard](docs/screenshots/07-customer-dashboard.png)

### 6. Partner Studio — Live Offers & Operations (`/partner`)
Dedicated deep-forest business management interface for partners to publish, edit, pause, or archive offers, track recovered TND revenue, verify customer pickup codes, and manage their business profile.

![LastCall Partner Studio](docs/screenshots/04-partner-studio.png)

### 7. Create & Edit Surplus Offers (`/partner/offers/new`)
Guided offer creation form with live TND-to-millimes conversion, automatic discount calculation, quick photo presets, live marketplace card preview, and **Publish** vs **Save as Draft** controls.

![LastCall Create Surplus Offer](docs/screenshots/03-create-offer.png)

### 8. Interactive Swagger / OpenAPI Documentation (`/api/docs`)
Self-documented REST API supporting cookie and bearer authorization testing directly from the browser.

![LastCall Swagger OpenAPI Docs](docs/screenshots/08-swagger-api.png)

---

## Permanent Demo Accounts & Seeded Data

Both permanent demo accounts are seeded idempotently into **PostgreSQL** via [back/prisma/seed.mjs](back/prisma/seed.mjs) with properly hashed `scrypt` passwords and authenticate through the real NestJS authentication endpoints (`POST /api/v1/auth/login`). They persist across Docker restarts without losing user-created offers or reservations.

| Role | Name / Business | Email | Password | City | Access |
|------|----------------|-------|----------|------|--------|
| **`PARTNER`** | **Golden Bakery** | `bakery@demo.lastcall.tn` | `DemoPass123!` | Tunis | Partner Studio (`/partner`), Create/Edit/Pause/Archive offers, Confirm pickups |
| **`CUSTOMER`** | **Amine Demo** | `amine@demo.lastcall.tn` | `DemoPass123!` | — | Explore Marketplace (`/offers`), Reserve baskets, Customer Dashboard (`/dashboard`), Cancel eligible reservations |

### Demo Business Profile (`Golden Bakery`)
- **Business Name**: `Golden Bakery`
- **City**: `Tunis`
- **Address**: `14 Avenue Habib Bourguiba, Centre Ville`
- **Description**: `Fresh bakery products and pastries at discounted prices.`

### Initial Seeded Offers (PostgreSQL Records)

All prices are stored accurately as integer **millimes** (`1 TND = 1,000 millimes`) to prevent floating-point rounding errors:

| Offer Title | Category | Original Price | Discounted Price | Discount | Initial Qty |
|-------------|----------|---------------|------------------|----------|-------------|
| **Croissant & Pastry Box** | `BAKERY` | `16.000 TND` (`16000`) | `6.500 TND` (`6500`) | `-59%` | `8` |
| **Fresh Bread Bundle** | `BAKERY` | `10.000 TND` (`10000`) | `4.000 TND` (`4000`) | `-60%` | `10` |
| **Mixed Bakery Surprise Box** | `BAKERY` | `20.000 TND` (`20000`) | `8.500 TND` (`8500`) | `-58%` | `6` |
| **Evening Pastry Selection** | `PASTRIES` | `24.000 TND` (`24000`) | `9.500 TND` (`9500`) | `-60%` | `7` |

### Live Partner -> Customer Demo Walkthrough

1. Open http://localhost:3000/login and click **Partner: Golden Bakery (`bakery@demo.lastcall.tn`)**, then **Sign In**.
2. In **Partner Studio** (`/partner`), click **Create Surplus Offer**, enter a title, description, TND prices, quantity, and pickup window, then click **Publish Offer Now**.
3. The offer is saved directly into PostgreSQL and appears immediately in Partner Studio's **Offers** tab with a **View in Marketplace** link—no manual page refresh required.
4. Click **Sign Out**, log in as **Customer: Amine Demo (`amine@demo.lastcall.tn`)**, and open **Explore Offers** (`/offers`).
5. Your newly published **Golden Bakery** offer appears live at the top of the marketplace. Open it, choose a quantity, and click **Reserve** to receive an instant `LC-XXXXXX` pickup code and watch stock decrement atomically.
6. Visit **My Reservations** (`/dashboard`), refresh the page to confirm PostgreSQL persistence, and optionally click **Cancel reservation** -> **Confirm cancel** to verify the reserved quantity is immediately restored to the offer's stock.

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
    Back -- "Prisma Transactions\n(millimes & atomic stock)" --> DB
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
│   ├── lib/                        # API client, live sync bus, centralized copy, TND formatters, types
│   ├── Dockerfile
│   └── package.json
├── back/                           # NestJS 12 REST API backend
│   ├── prisma/
│   │   ├── schema.prisma           # User, Business, Offer, Reservation models & enums
│   │   ├── migrations/             # Committed SQL migrations
│   │   └── seed.mjs                # Idempotent, non-destructive demo seed (Golden Bakery & Amine Demo)
│   ├── scripts/
│   │   └── local-pg.mjs            # Optional local embedded PostgreSQL 17 helper
│   ├── src/
│   │   ├── auth/                   # Register, login, logout, /me, PasswordService
│   │   ├── businesses/             # Business profile, cities, partner dashboard stats
│   │   ├── offers/                 # Public discovery, filtering, pagination, partner CRUD & status
│   │   ├── reservations/           # Transactional reservations, pickup codes, cancel & pickup flows
│   │   ├── health/                 # GET /health (DB liveness probe)
│   │   ├── prisma/                 # Singleton PrismaService
│   │   └── common/                 # Guards, decorators, exception filter, JSON request logger
│   ├── test/                       # Supertest E2E & concurrency test suite (PostgreSQL 17)
│   ├── Dockerfile
│   ├── docker-entrypoint.sh        # Runs migrations + idempotent seed before starting API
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
3. Runs the idempotent seed script (`node prisma/seed.mjs`) to ensure `Golden Bakery`, `Amine Demo`, and initial demo offers exist without duplicating or erasing user-created data.
4. Starts the NestJS API on port `3001`, followed by the Next.js frontend on port `3000`.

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

# Re-run idempotent demo seed inside Docker (safe to run multiple times)
docker compose exec backend npm run prisma:seed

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

# 4. Generate Prisma client, apply migrations, and seed demo accounts & offers
cd back
npm run prisma:generate
npm run prisma:migrate:deploy
npm run prisma:seed

# 5. Start NestJS backend (port 3001)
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
| `AUTO_SEED_DEMO` | Ensure permanent demo accounts & offers on Docker startup | `true` |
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
| `GET` | `/api/v1/offers` | Public | Paginated discovery (`search`, `category`, `city`, `maxPriceMillimes`, `availableOnly`, `sortBy`) |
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
npm test            # Vitest unit tests (PasswordService, OffersService, ReservationsService)
npm run test:e2e    # Full Supertest + real PostgreSQL 17 integration & 5-way concurrency test suite
npm run build       # Production TypeScript / NestJS build
```

### Frontend (`front/`)
```bash
cd front
npm run lint        # ESLint 10 + Next.js React 19 rules
npm run build       # Next.js 16 Turbopack + TypeScript production build
```
