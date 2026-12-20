# Phase 2 — GitHub Actions CI Pipeline Implementation Report (`ElaaProject / LastCall`)

**Date:** 2026-12-20
**Repository:** https://github.com/Farouk-MY/ElaaProject
**Branch:** `devops`
**Base Commit:** `fab29e6` (`chore(docker): finalize and validate Docker setup`)

---

## A. Executive Summary

- **Overall CI Implementation Status:** **Implemented and locally verified; awaiting push to `devops` for first remote GitHub Actions execution.**
- **Workflow Path:** `.github/workflows/ci.yml` (`LastCall CI`)
- **Local Validation Status:** **PASS** — Workflow YAML/semantic checks, every Backend job command (`npm ci` → `prisma:generate` → `tsc --noEmit` → `lint` → `test` → `test:e2e` → `build`), every Frontend job command (`npm ci` → `tsc --noEmit` → `lint` → `test` → `build`), and every Docker job command (`docker compose config --quiet` → `docker compose build --pull backend frontend` using only CI dummy env vars) exited with code `0`.
- **Remote GitHub Actions Execution:** **PENDING** (workflow file has not yet been committed or pushed to `origin/devops`, per your review-first instruction).
- **Readiness for Next Phase:** **PASS WITH LIMITATIONS — READY FOR PHASE 3** once you review, commit, and push the Phase 2 files to `devops` and verify the first remote `LastCall CI` run turns green on GitHub Actions.

---

## B. Git Safety

| Field                                        | Verified Value                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Current Branch**                     | `devops` (tracking `origin/devops`)                                            |
| **Base Commit**                        | `fab29e6` (`chore(docker): finalize and validate Docker setup`)                |
| **Current `HEAD` Commit**            | `fab29e6`                                                                        |
| **Commit or Push Performed?**          | **No** (no files staged, no commit created, no push performed, no PR opened) |
| **Pre-Existing UI Changes Preserved?** | **Yes — 100% untouched**                                                    |

### Pre-Existing Uncommitted Sign-In / Sign-Up UI Files (Preserved Untouched)

- `front/app/login/page.tsx`
- `front/app/register/page.tsx`
- `front/components/ui/button.tsx`
- `front/lib/__tests__/frontend-logic.test.mts`
- `design-system/lastcall/pages/auth.md`
- `front/components/auth/` (`auth-showcase-panel.tsx`, `login-client.tsx`, `register-client.tsx`)
- `front/lib/auth-validation.ts`

### Files Created or Modified by Phase 2

- **Created:** `.github/workflows/ci.yml`
- **Modified:** `back/test/app.e2e-spec.ts` (added `autoRehydrateSymlinks: true` for Linux `ubuntu-latest` `embedded-postgres` shared-library reliability)
- **Created:** `CI_PHASE2_REPORT.md`

---

## C. Workflow Architecture (`.github/workflows/ci.yml`)

```text
push (devops, main) | pull_request (main, devops) | workflow_dispatch
        │
        ├──► backend  (ubuntu-latest, Node 24, back/)  ──┐
        │                                                 ├──► docker-build (ubuntu-latest, needs: [backend, frontend])
        └──► frontend (ubuntu-latest, Node 24, front/) ──┘
```

- **Workflow Name:** `LastCall CI`
- **Triggers:**
  - `push` on `devops` and `main` (enables immediate execution on the first push to `devops`).
  - `pull_request` targeting `main` and `devops` (never uses `pull_request_target`).
  - `workflow_dispatch` for manual runs from the GitHub Actions UI.
- **Permissions & Security Settings:**
  - Top-level `permissions: { contents: read }` (least privilege; zero write or package-publishing scopes).
  - Concurrency control: `group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}` with `cancel-in-progress: true`.
  - Checkout uses `actions/checkout@v7` (verified via `git ls-remote`: `v7` → `v7.0.1`, commit `3d3c42e5aac5ba805825da76410c181273ba90b1`) with `persist-credentials: false`.
  - Node setup uses `actions/setup-node@v7` (verified via `git ls-remote`: `v7` → `v7.2.0`, commit `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`) with `node-version: '24'`.
  - No floating `@main`/`@master` references, no third-party actions, and no real credentials anywhere in YAML.
- **Caching Strategy:**
  - `backend` caches npm with `cache-dependency-path: 'back/package-lock.json'`.
  - `frontend` caches npm with `cache-dependency-path: 'front/package-lock.json'`.
  - Jobs do not share `node_modules`.
- **Jobs & Dependency Order:**
  1. **`backend`** (`ubuntu-latest`, `timeout-minutes: 15`, `working-directory: back`):
     `npm ci` → `npm run prisma:generate` → `npx tsc --noEmit` → `npm run lint` → `npm test` → `npm run test:e2e` (isolated real PostgreSQL 17 via `embedded-postgres`) → `npm run build`.
  2. **`frontend`** (`ubuntu-latest`, `timeout-minutes: 15`, `working-directory: front`, safe CI env `NEXT_PUBLIC_API_URL=http://localhost:3001`, `INTERNAL_API_URL=http://localhost:3001`, `NEXT_TELEMETRY_DISABLED=1`):
     `npm ci` → `npx tsc --noEmit` → `npm run lint` → `npm test` → `npm run build`.
  3. **`docker-build`** (`ubuntu-latest`, `timeout-minutes: 20`, `needs: [backend, frontend]`):
     Runs only if both `backend` and `frontend` pass. Uses safe non-secret CI-only dummy env variables (`DB_BOOTSTRAP_PARTNERS: 'false'`, `LASTCALL_CONTAINER_PREFIX: lastcall-ci`, dummy DB & JWT values) to run `docker --version`, `docker compose version`, `docker compose config --quiet`, and `docker compose build --pull backend frontend` (no container startup, no registry login, no image push).

---

## D. Test Results

All local CI-equivalent checks were executed directly on this machine (`Node v24.18.0`, `npm 11.6.2`, `Docker 29.10.2`, `Docker Compose v5.8.1`, `Python 3.13.15` + `PyYAML`).

| Area                            | Command                                                                                                                                | Result            | Exit Code | Notes                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | --------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Workflow validation**   | `python <scratch>/validate_ci_workflow.py` (`PyYAML` syntax + semantic/schema/script/env checks)                                   | **PASS**    |     `0` | Verified valid YAML (no tabs), triggers, `contents: read`, `concurrency`, `persist-credentials: false`, `@v7` pins, lockfile paths, all `npm run` scripts against both `package.json` files, and all required `${VAR:?...}` Compose variables (`JWT_SECRET`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `POSTGRES_USER`). `actionlint` is not installed locally (noted in Section F). |
| **Backend**               | `cd back; npm ci`                                                                                                                    | **PASS**    |     `0` | Clean lockfile install: 372 packages added (duration 3m27s on Windows NTFS + `@prisma/engines` binary download).                                                                                                                                                                                                                                                                                     |
| **Backend**               | `cd back; npm run prisma:generate`                                                                                                   | **PASS**    |     `0` | Generated Prisma Client `v6.19.3`.                                                                                                                                                                                                                                                                                                                                                                   |
| **Backend**               | `cd back; npx tsc --noEmit`                                                                                                          | **PASS**    |     `0` | Zero TypeScript errors.                                                                                                                                                                                                                                                                                                                                                                                |
| **Backend**               | `cd back; npm run lint`                                                                                                              | **PASS**    |     `0` | `oxlint --type-aware src/ test/`: `0 warnings and 0 errors` across 56 files.                                                                                                                                                                                                                                                                                                                       |
| **Backend**               | `cd back; npm test`                                                                                                                  | **PASS**    |     `0` | Vitest `4.1.12`: **7/7** test files, **39/39** unit tests passed.                                                                                                                                                                                                                                                                                                                        |
| **Backend**               | `cd back; npm run test:e2e`                                                                                                          | **PASS**    |     `0` | Real isolated PostgreSQL `17.12` (`embedded-postgres` with `autoRehydrateSymlinks: true`): **5/5** E2E suites passed (auth, rate limit, visibility, concurrency, pickup boundaries, pagination, bootstrap guards, PostgreSQL `CHECK` constraints).                                                                                                                                       |
| **Backend**               | `cd back; npm run build`                                                                                                             | **PASS**    |     `0` | `nest build` succeeded cleanly.                                                                                                                                                                                                                                                                                                                                                                      |
| **Frontend**              | `cd front; npm ci`                                                                                                                   | **PASS**    |     `0` | Clean lockfile install: 353 packages added, `0` vulnerabilities.                                                                                                                                                                                                                                                                                                                                     |
| **Frontend**              | `cd front; npx tsc --noEmit`                                                                                                         | **PASS**    |     `0` | Zero TypeScript errors.                                                                                                                                                                                                                                                                                                                                                                                |
| **Frontend**              | `cd front; npm run lint`                                                                                                             | **PASS**    |     `0` | ESLint 10 + Next.js React 19 rules passed with 0 errors/warnings.                                                                                                                                                                                                                                                                                                                                      |
| **Frontend**              | `cd front; npm test`                                                                                                                 | **PASS**    |     `0` | Node 24 native test runner: **8/8** suites, **16/16** tests passed.                                                                                                                                                                                                                                                                                                                        |
| **Frontend**              | `cd front; npm run build`                                                                                                            | **PASS**    |     `0` | Next.js `16.5.3` Turbopack compiled & prerendered all 12 routes using CI-only `NEXT_PUBLIC_API_URL=http://localhost:3001`.                                                                                                                                                                                                                                                                         |
| **Docker**                | `docker compose config --quiet` (default) & `docker compose -p lastcall_ci_check --env-file <scratch>/ci_dummy.env config --quiet` | **PASS**    |     `0` | Validated Compose interpolation with ONLY the exact CI dummy environment variables from `.github/workflows/ci.yml` (no real `.env` required).                                                                                                                                                                                                                                                      |
| **Docker**                | `docker compose -p lastcall_ci_check --env-file <scratch>/ci_dummy.env build --pull backend frontend`                                | **PASS**    |     `0` | Both images built cleanly (`lastcall_ci_check-backend` `904MB`, `lastcall_ci_check-frontend` `432MB`). Temporary `lastcall_ci_check-*` image tags removed afterwards; live `lastcall-*` containers remained untouched and healthy.                                                                                                                                                         |
| **Remote GitHub Actions** | Push `.github/workflows/ci.yml` to `origin/devops`                                                                                 | **PENDING** |       N/A | Not yet pushed (commit/push withheld per your instructions).                                                                                                                                                                                                                                                                                                                                           |

---

## E. Problems Found and Fixed

1. **Linux `embedded-postgres` shared-library symlink risk on Ubuntu CI runners (`back/test/app.e2e-spec.ts`):**
   - **What was discovered:** Inspecting `@embedded-postgres/linux-x64@17.12.0-beta.19` binaries with `ldd` inside a Linux `node:24-bookworm-slim` container and auditing `embedded-postgres/dist/symlinks.js` showed that the bundled PostgreSQL binaries link against `libicui18n.so.60`, `libicuuc.so.60`, and `libpq.so.5` symlinks created by `scripts/hydrate-symlinks.js` during `postinstall`. Because `autoRehydrateSymlinks` defaults to `false`, any CI environment where postinstall is skipped or cached without symlinks throws a fatal missing-symlink error.
   - **Fix applied:** Set `autoRehydrateSymlinks: true` on `new EmbeddedPostgres({ ... })` in `back/test/app.e2e-spec.ts` so symlinks are automatically verified and recreated at runtime on Linux without affecting the local Windows E2E workflow. Verified `npm run test:e2e` still passes 5/5 cleanly.

---

## F. Known Limitations

| # | Limitation                                                                                                   | Severity              | Impact                                                                                                                                                                                                                                                                                                                                                                        | Mitigation / Next Step                                                                                                                                                                   |
| - | ------------------------------------------------------------------------------------------------------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 | **Remote GitHub Actions run has not executed yet**                                                     | Medium (until pushed) | First-run `ubuntu-latest` behavior (specifically `embedded-postgres` execution on GitHub's hosted Ubuntu 24.04 image) can only be 100% confirmed after pushing `.github/workflows/ci.yml` and `back/test/app.e2e-spec.ts` to `origin/devops`.                                                                                                                       | Commit only Phase 2 files (`git add .github/workflows/ci.yml back/test/app.e2e-spec.ts CI_PHASE2_REPORT.md`), push to `devops`, and observe the `LastCall CI` run on GitHub.       |
| 2 | **`actionlint` CLI not installed on local Windows host**                                             | Low                   | Static workflow validation used a Python 3.13 + `PyYAML` structural/semantic validator instead of `actionlint`'s full GitHub Actions type-checker and `shellcheck` integration.                                                                                                                                                                                         | First remote GitHub Actions run will validate full runner schema natively; optionally install `actionlint` locally if desired.                                                         |
| 3 | **Local tests ran on Windows `x86_64`, whereas CI runs on `ubuntu-latest`**                        | Low                   | Backend/Frontend unit, typecheck, lint, and Next.js/NestJS builds are OS-independent, and Docker image builds ran inside Linux containers via Docker Desktop; however, `embedded-postgres` E2E ran locally on Windows (`@embedded-postgres/windows-x64`).                                                                                                                 | Hardened Linux symlink hydration (`autoRehydrateSymlinks: true`) and `LC_ALL=C` / `--locale=C` in `back/test/app.e2e-spec.ts`; verify on the first remote `ubuntu-latest` run. |
| 4 | **Pre-existing uncommitted Sign-In/Sign-Up UI files were present during local frontend/Docker builds** | Informational         | Those 9 files were preserved untouched and passed local `tsc`, `eslint`, `npm test` (`16/16`), `next build`, and Docker image builds cleanly. Note that if you commit ONLY Phase 2 files without those 9 UI files, GitHub Actions will test the committed `fab29e6` UI (`14/14` frontend tests), which was already verified green in the prior acceptance pass. | Keep commits cleanly separated (`git add` only Phase 2 files first, then handle the Sign-In/Sign-Up UI commit separately as you prefer).                                               |

---

## G. Remote Verification

- **Status:** **PENDING**
- The new workflow file `.github/workflows/ci.yml` exists locally on branch `devops` and has **not** been committed or pushed to GitHub.
- Remote GitHub Actions execution **cannot** be confirmed until you review, explicitly stage only the Phase 2 files, commit, and push to `origin/devops`:
  ```bash
  git add .github/workflows/ci.yml back/test/app.e2e-spec.ts CI_PHASE2_REPORT.md
  git commit -m "ci: add GitHub Actions CI workflow for backend, frontend, and Docker builds"
  git push origin devops
  ```
- Then open **GitHub → Actions → LastCall CI** and verify that `backend`, `frontend`, and `docker-build` all finish green on `ubuntu-latest`.

---

## H. Final Decision

### **PASS WITH LIMITATIONS — READY FOR PHASE 3**

**Justification:**

- `.github/workflows/ci.yml` implements the full **Install → Lint → Test → Build → Docker Image Build** architecture cleanly with minimal permissions (`contents: read`), `persist-credentials: false`, verified `@v7` official actions, separate npm caches, `timeout-minutes`, concurrency cancellation, and strict `needs: [backend, frontend]` gating before `docker-build`.
- Every local equivalent command across workflow validation (`exit 0`), Backend (`39/39` unit tests, `5/5` PostgreSQL 17 E2E suites, `0` lint/tsc errors, build `exit 0`), Frontend (`16/16` unit tests, `0` lint/tsc errors, build `exit 0`), and Docker (`docker compose config --quiet` and `docker compose build --pull backend frontend` using CI-only dummy env vars, `exit 0`) succeeded cleanly while leaving all 9 pre-existing UI files and live Docker containers completely untouched.
- Marked **PASS WITH LIMITATIONS** solely because the first remote GitHub Actions run on `ubuntu-latest` is **PENDING** your explicit commit and push to `origin/devops` (and local validation used `PyYAML` rather than `actionlint`). Once that remote run passes on `devops`, the repository is ready to proceed to Phase 3.
