# LastCall — Local Food Surplus Marketplace

**LastCall** is a full-stack food surplus marketplace built for Tunisia that connects local bakeries, restaurants, cafés, pâtisseries, and grocery stores with nearby customers who want to rescue fresh unsold food at discounted prices (40–65% off) instead of letting it go to waste.

Customers reserve surplus baskets online with zero booking fees, receive a unique pickup code (`LC-XXXXXX`), and pay directly in **Tunisian Dinars (TND)** at the partner counter during the scheduled pickup window.

---

## Core Features

### Public Marketplace & Customer Experience
- **Editorial Marketplace Landing Page (`/`)**: Value proposition, instant offer/city search bar, popular surplus categories (`Bakery`, `Meals`, `Pastries`, `Groceries`, `Other`), live featured offers, 3-step How It Works funnel, and dual customer/partner value highlights.
- **Offer Discovery (`/offers`)**: Full-text search (by offer title, description, or business name), category filters, city/location filtering, maximum price filter, in-stock filter, sorting (`Pickup soonest`, `Biggest discount`, `Lowest price`, `Newest`), and pagination.
- **Offer Details & Instant Reservation (`/offers/[id]`)**: Full offer & partner business profile, exact TND discount breakdown, live stock availability, pickup time window, quantity selector, and unavailable/sold-out/paused/expired states.
- **Customer Dashboard (`/dashboard`)**: Overview metrics (active pickups, collected rescues, estimated TND saved), active reservation cards with copyable monospace pickup codes, self-service cancellation (with automatic stock restoration), and reservation history.

### Partner Business Experience ("Partner Studio")
- **Partner Onboarding (`/register?role=PARTNER`)**: Atomic registration that creates both the partner account and their business profile.
- **Partner Dashboard (`/partner`)**: Operational console with live KPIs (active offers, available surplus units, pending & completed pickups, recovered TND revenue), offers management (`Publish`, `Pause`, `Archive`, `Edit`), customer reservation lookup by pickup code with one-click **"Mark Picked Up"** confirmation, and business profile management.
- **Create & Edit Offers (`/partner/offers/new`, `/partner/offers/[id]/edit`)**: Live TND-to-millimes conversion, real-time discount percentage preview, pickup window validation, stock integrity checks, and **Publish** vs **Save as Draft** controls.

### Security & Business Integrity
- **HttpOnly JWT Cookie Authentication** (`lastcall_token`) — no tokens stored in `localStorage`.
- **Timing-safe `scrypt` Password Hashing** with dummy-hash verification on unknown emails.
- **Role-Based Access Control** (`CUSTOMER` and `PARTNER`; public `ADMIN` registration is strictly rejected).
- **Transactional Concurrency-Safe Reservations**: Atomic conditional `UPDATE` inside Prisma transactions prevents overselling under concurrent requests, prevents double-cancellation stock inflation, and prevents duplicate pickup confirmation.
- **Exact Integer Currency Storage**: All prices are stored in PostgreSQL as integer **millimes** (`1 TND = 1,000 millimes`) to prevent floating-point rounding bugs.

---

## Architecture & Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS v4, Lucide Icons |
| **Backend** | NestJS 12 (ESM), TypeScript 6, class-validator, class-transformer, Swagger / OpenAPI |
| **Database & ORM** | PostgreSQL 17, Prisma ORM 6 (`prisma migrate` + seed script) |
| **Testing & Quality** | Vitest 4, Supertest, Oxlint (type-aware), ESLint 10, `embedded-postgres` (real PostgreSQL 17 E2E suite) |
| **Containerization** | Multi-stage Dockerfiles (`front/Dockerfile`, `back/Dockerfile`) & `docker-compose.yml` |
| **Logging** | NestJS 12 structured JSON stdout logging with request IDs, duration, and field redaction (ready for future Prometheus / Grafana / Loki integration) |

---

## Project Structure

```text
project/
├── design-system/
│   └── lastcall/
│       └── MASTER.md               # UI/UX Pro Max persisted design system
├── front/                          # Next.js 16 App Router frontend
│   ├── app/                        # Pages: /, /offers, /offers/[id], /login, /register, /dashboard, /partner/*
│   ├── components/                 # Reusable UI primitives, layout, offer & reservation components
│   ├── context/                    # AuthProvider (HttpOnly cookie session state)
│   ├── lib/                        # API client, centralized UI copy, TND formatters, strict types
│   ├── Dockerfile
│   └── package.json
├── back/                           # NestJS 12 REST API backend
│   ├── prisma/
│   │   ├── schema.prisma           # User, Business, Offer, Reservation models + enums
│   │   ├── migrations/             # Committed Prisma SQL migrations
│   │   └── seed.mjs                # Realistic Tunisian demo businesses, offers & reservations
│   ├── scripts/
│   │   └── local-pg.mjs            # Optional embedded PostgreSQL 17 helper for local dev without Docker
│   ├── src/
│   │   ├── auth/                   # Registration, login, logout, /me, timing-safe PasswordService
│   │   ├── businesses/             # Business profile, cities, partner dashboard stats
│   │   ├── offers/                 # Public discovery, filtering, pagination, partner CRUD & status
│   │   ├── reservations/           # Transactional booking, pickup codes, cancel & pickup flows
│   │   ├── health/                 # GET /health (DB liveness probe)
│   │   ├── prisma/                 # Singleton PrismaService
│   │   └── common/                 # Guards, decorators, exception filter, JSON request logger
│   ├── test/                       # Supertest E2E suite against real PostgreSQL 17
│   ├── Dockerfile
│   ├── docker-entrypoint.sh
│   └── package.json
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## Prerequisites

- **For Docker startup (recommended)**: Docker Desktop / Docker Engine + Docker Compose v2
- **For local development**: Node.js `>= 22` (tested on Node `24.18`), npm `>= 10`, and PostgreSQL `17` (or use the bundled `npm run db:local` script in `back/` which runs embedded PostgreSQL 17 locally)

---

## Environment Configuration

Copy the template environment file at the repository root before starting:

```bash
cp .env.example .env
```

| Variable | Description | Example / Default |
|----------|-------------|-------------------|
| `POSTGRES_USER` | PostgreSQL username | `lastcall` |
| `POSTGRES_PASSWORD` | PostgreSQL password (never commit real secrets) | `change_this_local_db_password` |
| `POSTGRES_DB` | PostgreSQL database name | `lastcall_db` |
| `POSTGRES_PORT` | Host PostgreSQL port | `5432` |
| `DATABASE_URL` | Prisma PostgreSQL connection URI (local dev) | `postgresql://lastcall:...@localhost:5432/lastcall_db?schema=public` |
| `PORT` / `BACKEND_PORT` | Backend API listen port | `3001` |
| `JWT_SECRET` | Secret key for signing JWT cookies (>= 32 chars) | *(set in `.env`)* |
| `JWT_EXPIRES_IN` | JWT validity duration | `7d` |
| `COOKIE_SECURE` | Set `true` behind HTTPS, `false` for local HTTP | `false` |
| `FRONTEND_URL` | Allowed CORS origin(s) for credentials | `http://localhost:3000` |
| `LOG_FORMAT` | `json` (structured stdout) or `pretty` | `json` |
| `AUTO_SEED_DEMO` | Seed demo dataset automatically on empty DB in Docker | `true` |
| `FRONTEND_PORT` | Host frontend port | `3000` |
| `NEXT_PUBLIC_API_URL` | Browser-accessible API URL | `http://localhost:3001` |
| `INTERNAL_API_URL` | Container-to-container API URL for SSR | `http://backend:3001` (Docker) / `http://localhost:3001` (local) |

---

## Running with Docker Compose

1. Create your `.env` file from the example:
   ```bash
   cp .env.example .env
   ```
2. Build and start PostgreSQL, NestJS Backend (automatically runs `prisma migrate deploy` + initial demo seed), and Next.js Frontend:
   ```bash
   docker compose up --build
   ```
3. Access the running stack:
   - **Frontend Marketplace**: http://localhost:3000
   - **Backend REST API**: http://localhost:3001/api/v1
   - **Swagger / OpenAPI Docs**: http://localhost:3001/api/docs
   - **Health Check**: http://localhost:3001/health
4. Inspect structured logs:
   ```bash
   docker compose logs -f backend
   ```
5. Stop containers (preserving PostgreSQL volume):
   ```bash
   docker compose down
   ```

---

## Local Development (Without Docker)

1. Install dependencies:
   ```bash
   cd back && npm install
   cd ../front && npm install
   ```
2. Configure `.env` at the project root (`cp .env.example .env`) and ensure PostgreSQL 17 is running (if you don't have local PostgreSQL installed, run `cd back && npm run db:local` in a terminal to launch an embedded PostgreSQL 17 cluster).
3. Generate Prisma client, apply migrations, and seed demo data:
   ```bash
   cd back
   npm run prisma:generate
   npm run prisma:migrate:deploy
   npm run prisma:seed
   ```
4. Start the backend API on port `3001`:
   ```bash
   cd back
   npm run start:dev
   ```
5. In a second terminal, start the Next.js frontend on port `3000`:
   ```bash
   cd front
   npm run dev
   ```

---

## Database Migrations & Seeding

```bash
# Apply committed production migrations
cd back && npm run prisma:migrate:deploy

# Create a new migration during development
cd back && npx prisma migrate dev --name <migration_name>

# Re-seed demo businesses, offers, and reservations
cd back && npm run prisma:seed

# Inside Docker Compose:
docker compose exec backend npm run prisma:seed
```

---

## Testing, Linting & Production Builds

### Backend (`back/`)
```bash
cd back
npm run lint        # Oxlint type-aware static analysis
npm test            # Unit tests (Vitest)
npm run test:e2e    # Full Supertest + real PostgreSQL 17 integration & concurrency suite
npm run build       # Production TypeScript / NestJS build
```

### Frontend (`front/`)
```bash
cd front
npm run lint        # ESLint 10 + Next.js React 19 rules
npm run build       # Next.js 16 Turbopack + TypeScript production build
```

---

## API Overview

Interactive documentation is available at **`http://localhost:3001/api/docs`**.

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `GET` | `/health` | Public | API & PostgreSQL connectivity check |
| `POST` | `/api/v1/auth/register` | Public | Register `CUSTOMER` or `PARTNER` (+ business profile) |
| `POST` | `/api/v1/auth/login` | Public | Authenticate & issue HttpOnly JWT cookie |
| `POST` | `/api/v1/auth/logout` | Public | Clear authentication cookie |
| `GET` | `/api/v1/auth/me` | Authenticated | Return current authenticated user profile |
| `GET` | `/api/v1/businesses/cities` | Public | List cities with partner businesses |
| `GET` | `/api/v1/businesses/me` | `PARTNER` | Business profile, overview KPIs & recent reservations |
| `PATCH` | `/api/v1/businesses/me` | `PARTNER` | Update partner business profile |
| `GET` | `/api/v1/offers` | Public | Paginated discovery with search, category, city, price & sort |
| `GET` | `/api/v1/offers/partner/me` | `PARTNER` | List all offers owned by partner's business |
| `GET` | `/api/v1/offers/:id` | Public | Offer details (drafts restricted to owning partner) |
| `POST` | `/api/v1/offers` | `PARTNER` | Create a new surplus offer (`ACTIVE` or `DRAFT`) |
| `PATCH` | `/api/v1/offers/:id` | `PARTNER` | Edit an owned offer with stock integrity checks |
| `PATCH` | `/api/v1/offers/:id/status` | `PARTNER` | Publish, pause, archive, or revert owned offer to draft |
| `POST` | `/api/v1/reservations` | `CUSTOMER` | Transactionally reserve stock & generate pickup code |
| `GET` | `/api/v1/reservations/my` | `CUSTOMER` | List authenticated customer's reservations |
| `GET` | `/api/v1/reservations/partner` | `PARTNER` | List & search reservations for partner's business |
| `PATCH` | `/api/v1/reservations/:id/status` | Owner | Customer cancels (`CANCELLED`) or Partner confirms (`PICKED_UP`) |

---

## Seeded Demo Accounts

All demo accounts use synthetic `@demo.lastcall.tn` emails and the demo password **`DemoPass123!`** (quick-fill buttons are also available on `/login`):

| Role | Email | Business / Profile |
|------|-------|--------------------|
| `CUSTOMER` | `amine@demo.lastcall.tn` | Amine Ben Salem (has active & past reservations) |
| `CUSTOMER` | `salma@demo.lastcall.tn` | Salma Trabelsi |
| `PARTNER` | `bakery@demo.lastcall.tn` | Maison Dorée Artisan Bakery (La Marsa, Tunis) |
| `PARTNER` | `kitchen@demo.lastcall.tn` | Dar El Medina Kitchen (Centre Urbain Nord, Tunis) |
| `PARTNER` | `patisserie@demo.lastcall.tn` | Pâtisserie Jasmin & Pistache (Khezama, Sousse) |
| `PARTNER` | `market@demo.lastcall.tn` | Primeur Carthage Bio Market (Les Berges du Lac, Tunis) |
