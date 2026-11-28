# PlantOS

PlantOS identifies plants from a photo and suggests how to care for them. It is
a Next.js (App Router) full-stack app: the browser prepares the photo, and
server routes talk to identification providers so API keys never reach the
client.

## How it works

1. **Choose a photo** — upload (file picker or drag-and-drop), use the in-page
   camera, or on phones open the native camera. The camera is only requested
   after the user chooses it and reads a short explanation.
2. **Review** — the photo is validated (JPEG/PNG/WebP, ≤ 10 MB, ≥ 64 px; HEIC
   gets specific guidance), resized to ≤ 1600 px and previewed. Every step can
   be cancelled.
3. **Results** — species matches with High/Medium/Low confidence, alternatives,
   a separate health check, and care tips. Uncertain results are worded as
   uncertain. If identification services are down, the user can opt into a
   clearly labelled on-device guess (MobileNet, loaded on demand).

History is opt-in: a result is saved only when the user taps **Save to
history** (or enables auto-save). Only a ~320 px thumbnail is stored, in
IndexedDB, capped at 100 entries. History supports search, favorites, notes,
delete, and side-by-side comparison.

## Requirements

- Node.js 20.9+ and npm
- HTTPS or `localhost` for in-page camera access

## Run locally

```bash
npm ci
cp .env.example .env.local   # add at least one identification key
npm run dev
```

Open http://localhost:3000. Without keys the app still runs; identification
returns a clear "not configured" message. See `PLANT_API_SETUP.md`.

## Quality checks

```bash
npm run typecheck
npm run lint
npm run test:coverage   # enforces thresholds for validation, providers, confidence
npm run build
```

CI runs the same steps in `.github/workflows/ci.yml`.

## Architecture

```
app/
  api/identify     POST  validate image → providers (Plant.id → Pl@ntNet) → normalized result
  api/care         GET   care info from Perenual (cached 24 h per instance)
  api/plants       GET   deprecated alias of /api/care
  api/health       GET   liveness + which providers are configured (no provider calls)
  api/telemetry    POST  Web Vitals and client errors → structured logs
src/
  features/identification/   workflow hook, camera, image validation, API client, UI
  server/                    config, providers, retry/timeout HTTP, rate limits, guards, logger
  lib/                       error hierarchy, confidence rules, telemetry client
  stores/                    Zustand store persisted to IndexedDB (with v0→v2 migration)
public/sw.js                 offline service worker (never caches /api)
```

**Provider contract.** Each provider implements `IdentificationProvider` or
`CareProvider` (`src/server/providers/types.ts`) and returns the normalized
types in `src/features/identification/types.ts`. Provider payloads never reach
the browser. Add a provider by implementing the interface and registering it in
`registry.ts`.

**Errors.** `src/lib/errors.ts` defines `InvalidImageError`,
`CameraPermissionError`, `ProviderUnavailableError`, `DetectionNotFoundError`,
`RateLimitError`, etc. Each has a stable `code` that crosses the API boundary.

**Security.** Keys are server-only; uploads are validated by magic bytes and
dimensions and never persisted; POST routes reject cross-origin requests;
per-client rate limits; provider timeouts with exponential-backoff retries;
CSP and security headers in `next.config.js`.

**Monitoring.** Server logs are one JSON object per line (secrets redacted).
The client reports Web Vitals and errors to `/api/telemetry`. To use Sentry or
similar, replace `send()` in `src/lib/telemetry.ts` and `write()` in
`src/server/logger.ts`.

## Before a public launch

The in-memory rate limiter and care cache are per instance; on serverless or
multiple instances, back them with Redis/Upstash. Add authentication if you
need per-user quotas or cloud-synced history.
