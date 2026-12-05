# Kobji Dubiye (কব্জি ডুবিয়ে)

Multi-role food marketplace for web and Android (Customer, Vendor, Delivery Agent, Admin), launching in **Shukhobrishti, New Town, Kolkata**.

## Monorepo Structure

```text
apps/
  api/          # NestJS + TypeScript backend API
  mobile-web/   # Expo + Expo Router app (Web & Android)
packages/
  shared/       # Shared TypeScript types, Zod schemas, constants, i18n
```

## Prerequisites

- **Node.js** `>= 22`
- **pnpm** `>= 9` (`npm install -g pnpm`)
- **Docker** (for local PostgreSQL, MinIO, and Mailpit)

## Local Setup

1. **Clone and install dependencies**

   ```bash
   pnpm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

3. **Start local infrastructure (PostgreSQL, MinIO, Mailpit)**

   ```bash
   docker compose up -d
   ```

   - PostgreSQL: `localhost:5432`
   - MinIO S3 API: `http://localhost:9000` (Console: `http://localhost:9001`, `minioadmin` / `minioadmin`)
   - Mailpit SMTP: `localhost:1025` (Web UI: `http://localhost:8025`)

4. **Build shared package, generate Prisma Client, run migrations & seed**

   ```bash
   pnpm --filter @kobji/shared build
   pnpm --filter @kobji/api prisma:generate
   pnpm --filter @kobji/api prisma:deploy
   pnpm --filter @kobji/api prisma:seed
   ```

5. **Run the API and App**

   In terminal 1 (API):

   ```bash
   pnpm dev:api
   ```

   - Health check: `http://localhost:3001/health`
   - OpenAPI / Swagger docs: `http://localhost:3001/docs`

   In terminal 2 (Expo Web / Android):

   ```bash
   pnpm dev:app
   ```

   Press `w` to open Web or `a` to open Android (with an emulator/device connected).

## Verification Commands

```bash
pnpm lint
pnpm format:check
pnpm type-check
pnpm test
```

## Documentation

- [Database ER Diagram & Data Dictionary](./docs/DATABASE.md)
- [Security, Data Privacy & Backup Strategy](./docs/SECURITY_AND_PRIVACY.md)
- [Operations Runbook & Known Issues](./docs/RUNBOOK.md)
- [Google Play Store Listing Checklist](./docs/PLAY_STORE_LISTING.md)
- [Branching & Protection Rules](./.github/BRANCH_RULES.md)
