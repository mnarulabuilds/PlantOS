# Plant provider setup

PlantOS calls providers only from Next.js server routes, so keys never appear
in browser bundles.

1. Copy `.env.example` to `.env.local`.
2. Get keys:
   - **Plant.id** (Kindwise) — species + health assessment. Used first.
   - **Pl@ntNet** — species fallback. Optionally set `PLANTNET_PROJECT`
     (default `all`).
   - **Perenual** — optional care information.
3. Set them in `.env.local` (never with a `NEXT_PUBLIC_` prefix):

   ```dotenv
   PLANT_ID_API_KEY=...
   PLANTNET_API_KEY=...
   PERENUAL_API_KEY=...
   ```

4. Restart `npm run dev`, then check `http://localhost:3000/api/health` —
   `status` is `ok` once at least one identification provider is configured.

## Behaviour

- Identification tries Plant.id, then Pl@ntNet. A provider error or "no match"
  falls through to the next provider.
- Each provider call has a timeout (`PROVIDER_TIMEOUT_MS`, default 20 s) and
  retries transient failures (`PROVIDER_RETRIES`, default 2) with exponential
  backoff.
- Plant.id health assessment uses one extra credit per identification.
- Uploaded images are validated, forwarded, and discarded. Nothing is written
  to disk.
- `/api/identify` is limited to `IDENTIFY_RATE_LIMIT_PER_MINUTE` (default 10)
  per client; `/api/care` to `CARE_RATE_LIMIT_PER_MINUTE` (default 30). Client
  identity uses `x-forwarded-for` only when `TRUST_PROXY` is enabled.

## Deploying

Use a host that runs Next.js server routes (Vercel, Netlify, a Node server, or
a container with `NEXT_OUTPUT=standalone npm run build`). Static hosts such as
GitHub Pages can't run the API routes. If you serve the app from more than one
origin (for example preview deployments), list the extra origins in
`ALLOWED_ORIGINS`. Rotate keys in the provider dashboards and update the host's
environment variables; no code change is needed.
