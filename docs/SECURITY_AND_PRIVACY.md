# Security, Data Privacy & Backup Strategy

## 1. OWASP Top 10 Review & Controls

| Area                             | Control Implemented                                                                                                                                                                                                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Broken Access Control**        | Server-side `JwtAuthGuard` + `RolesGuard` (`@Roles`, `@RequireApproved`) on every protected endpoint. Cross-agent, cross-customer, and cross-vendor resource ownership checks enforced in services.                         |
| **Cryptographic Failures**       | Passwords hashed with `scryptSync` + 16-byte random salt (`timingSafeEqual`). OTPs, refresh tokens, and single-use pickup/delivery codes stored as SHA-256 hashes. Signed document URLs use HMAC-SHA256 with 5-min expiry.  |
| **Injection & Input Validation** | Parameterized Prisma queries everywhere. Strict Zod validation (`ZodValidationPipe`) and NestJS `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`).                                                         |
| **Insecure Design**              | Atomic conditional stock decrement (`availableQty: { gte: qty }`) prevents overselling. Forward-only vendor & delivery status transitions. 7-day Party lock and 24-hour Daily cut-off enforced server-side.                 |
| **Security Misconfiguration**    | `SecurityHeadersMiddleware` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, HSTS in production). `CORS_ORIGIN` restricted via env vars. Secrets loaded strictly from environment variables. |
| **Rate Limiting & DoS**          | `RateLimitMiddleware` limits requests per IP/path with `429 Too Many Requests` + `Retry-After`. OTPs enforce 60s resend cooldown and 5-attempt lockout.                                                                     |
| **File Upload Safety**           | `StorageController` whitelists `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, enforces 10 MB max size, and rejects path traversal characters.                                                                  |

## 2. Data Privacy Controls

- **Location Privacy:** GPS pings (`AgentLocationPing`) require explicit consent (`locationConsentGranted`), are accepted only while Online or on an active delivery, and include a 30-day `retainUntil` timestamp purged by `DeliveryService.purgeExpiredLocationPings()`.
- **Masked PII:** Delivery agents see only the customer's first name, drop address, and masked phone number (`maskPhoneNumber`).
- **No Card Data:** Payments use UPI QR / UTR reference numbers; no card or bank-card data is ever stored.
- **Audit Trail:** All admin approvals/rejections/suspensions, status reversals, payment verifications, and settings updates are logged in `AuditLog`.

## 3. Backup & Restore Strategy

- **Automated Daily Backups:** Run `pg_dump --format=custom --no-owner "$DATABASE_URL"` daily via scheduled CI/host cron and upload encrypted `.dump` files to S3-compatible storage (`ap-south-1` / Mumbai) with 30-day retention.
- **Point-in-Time Recovery (PITR):** Enable WAL archiving on managed PostgreSQL in production.
- **Restore Drill:** Test monthly restore into staging using `pg_restore --clean --if-exists -d "$STAGING_DATABASE_URL" backup.dump` followed by `pnpm --filter @kobji/api prisma:deploy`.
