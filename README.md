# RUBASHKA

Current local verification and development plan: [central warehouse and COD checkout](docs/stage-reports/FULFILLMENT_2026-12-11.md) and [next steps](NEXT_STEPS.md). The [2026-12-10 audit](docs/audit/CURRENT_STATE_2026-12-10.md) and [earlier progress](docs/stage-reports/PROGRESS_2026-12-11.md) record previous baselines.

Node 24+, PostgreSQL. Run `ISHGA_TUSHIR.cmd` on Windows or `npm run dev` to open the local marketplace at http://127.0.0.1:4180. The separate legacy demo uses `npm start` on port 4173.

## One-command local marketplace
After npm ci run `npm run dev`. The Windows/Linux launcher initializes a dedicated libos_dev cluster on loopback port 15468, applies migrations and seeds it once. Credentials are generated under .local/dev.json. Restarting preserves data. Do not publish the development OTP endpoint. The legacy demo remains accessible through its original launcher.

The local demo uses **login and password** on the Profile screen. The five accounts cover administrator, moderator, seller, customer and courier. [Demo access and roles](docs/DEMO_ACCESS.md).

The development launcher defaults to `LIBOS_OFFLINE_DEMO=true`. This enables local style suggestions, a synthetic delivery estimate and simulated payouts. Set it to `false` in `.local/dev.env` and restart to use configured providers. Deployment environments ignore the demo flag.

Run `npm run verify` for typecheck, lint, build, unit/contract tests, legacy smoke and the isolated database/browser suite. The browser suite uses Microsoft Edge by default; set `BROWSER_CHANNEL` for another installed Playwright-compatible channel. Source TypeScript uses Node's built-in type stripping, checked by `erasableSyntaxOnly`; no experimental transform flag is required.

GitHub Actions runs the same suite from a clean checkout with Node 24, Chromium and PostgreSQL 18. To verify against a dedicated PostgreSQL test server locally, set `TEST_POSTGRES_URL` to its `/postgres` maintenance database using a role with `CREATEDB`. The suite creates a unique `libos_test_…` database and drops it after the run. With the variable unset it uses embedded PostgreSQL.

## Central warehouse and delivery

Goods must be physically received in **Admin → RUBASHKA ombori** before they can be purchased. Existing seller stock is not automatically marked as received. **Admin → Yetkazish tarifi** sets the hub address and map pin. The initial owner-authorized tariff is **3,500 UZS/km**, with no minimum charge. Customers choose their delivery point on a map. Delivery is operated by RUBASHKA from one central hub, with one road-distance delivery charge per order, including multiple sellers. Payment is collected on delivery.

Configure an OSRM-compatible `DELIVERY_ROUTING_URL` in the API environment or `.local/dev.env` for the development launcher; the current local workspace uses the OSRM demonstration service. The admin must select the real warehouse map pin before checkout; no warehouse location is fabricated. The checkout quote lasts five minutes; pending reservations expire after 30 minutes. [Full contract and remaining work](docs/architecture/FULFILLMENT_AND_DELIVERY.md).

## Marketplace development
Run `npm ci`. Copy .env.example to .env. Set DATABASE_URL to a dedicated database and AUTH_SECRET to at least 32 random bytes. Set PUBLIC_ORIGIN to the exact browser origin. Development OTP is returned only by the development/test adapter. Use loopback for development. ADMIN_TOTP_KEYS maps privileged user UUIDs to individual random hexadecimal TOTP secret keys. Keep this file private.
```
node --env-file=.env database/migrate.mjs
node --env-file=.env database/seed.mjs
node --env-file=.env apps/api/server.ts
```
Seed is optional, requires empty users and a database whose name begins libos_dev or libos_test. Open http://127.0.0.1:4180, /seller or /admin. Seed phone numbers are synthetic; query your development users table. In Compose use postgres as database hostname and configure the same password in DATABASE_URL and POSTGRES_PASSWORD. Run docker compose up --build. Compose does not seed.
```
npm run build
npm run typecheck
npm test
node tests/stage1.mjs
```
The integration suite initializes a fresh temporary PostgreSQL cluster on port 15469. See docs/stage-reports for verification and outstanding requirements.

## AI connection
Run npm run ai:check to inspect configuration without exposing credentials. See docs/ai/LIVE_CONNECTION.md for the private .local/ai.env setup and the single-request live check.
