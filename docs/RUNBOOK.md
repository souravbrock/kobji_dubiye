# Operations Runbook & Release Checklist

## 1. Environments & Deployment

| Environment         | Branch / Trigger          | Workflow                                                     |
| ------------------- | ------------------------- | ------------------------------------------------------------ |
| **CI Verification** | PR to `main` or `develop` | `.github/workflows/ci.yml` (lint, format, type-check, tests) |
| **Staging**         | Merge to `develop`        | `.github/workflows/deploy-staging.yml`                       |
| **Production**      | Release tag `v*.*.*`      | `.github/workflows/deploy-production.yml`                    |

### Required GitHub Actions Secrets

- `STAGING_DEPLOY_WEBHOOK`, `STAGING_DATABASE_URL`
- `PRODUCTION_DEPLOY_WEBHOOK`, `PRODUCTION_DATABASE_URL`
- `EXPO_TOKEN` (for EAS Android & Web builds)

### Web Hosting Export

```bash
pnpm --filter @kobji/mobile-web build
# Outputs static SPA bundle to apps/mobile-web/dist/
```

### Android Release Build (AAB via EAS)

```bash
cd apps/mobile-web
eas build --platform android --profile production
```

(Or locally with Gradle after `npx expo prebuild --platform android`: `./gradlew bundleRelease`.)

## 2. Database & Scheduled Maintenance

- Apply migrations on deploy: `pnpm --filter @kobji/api prisma:deploy`
- Trigger Daily cut-off orders: `POST /admin/daily/generate-due-orders`
- Purge expired (>30d) GPS pings: call `DeliveryService.purgeExpiredLocationPings()` daily.

## 3. Known Issues & Future Work Checklist

- [ ] Wire live S3/MinIO presigned binary PUT/GET streaming in `StorageService` (currently uses S3 key + HMAC signed access links).
- [ ] Wire real telephony proxy (Exotel/Twilio) behind `TelephonyService` (currently `NoopTelephonyProvider` with masked numbers).
- [ ] Add interactive Google Maps SDK tiles & native Android background `expo-location` foreground-service task once `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` and EAS credentials are configured.
- [ ] Add automated Nest `@Cron` / BullMQ workers for Daily order generation, Party auction auto-close, 2-min delivery offer timeout, and 30-day GPS ping purge.
- [ ] Add Bengali (`bn`) translation file (`packages/shared/src/i18n/bn.ts`) and language switcher.
- [ ] Execute live `prisma migrate deploy`, `prisma db seed`, and Android `.aab` Play Store internal track install against production API once Docker/Postgres and EAS secrets are configured.
