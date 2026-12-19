# Security model

This document describes the security boundaries of PlantOS. It is not a
security certification or penetration-test report.

## Protected assets

- Provider API keys for Plant.id, Pl@ntNet, and Perenual.
- Uploaded plant photos, which are processed and discarded.
- Availability of paid identification quota.

## Trust boundaries

- The browser is untrusted. Uploads, origins, and forwarding headers can be
  forged.
- Next.js server routes are the only place keys are read.
- GitHub Pages and other static hosts cannot run this app: identification and
  care require Node server routes.

## Current safeguards

- Keys are server-only and never exposed through `NEXT_PUBLIC_*` variables.
- Identification uploads require a valid `Content-Length`, enforce the 10 MB
  cap before and after reading the body, sniff magic bytes, and fail closed
  when pixel dimensions cannot be parsed.
- `POST /api/identify`, `POST /api/telemetry`, and `GET /api/care` reject
  cross-site browser requests.
- Rate-limit keys ignore `x-forwarded-for` and `x-real-ip` unless
  `TRUST_PROXY` is enabled on a host whose reverse proxy overwrites those
  headers.
- The in-memory rate limiter and care cache protect one process. Multi-instance
  or serverless deploys need a shared store such as Redis or Upstash.
- Provider and API logs redact secrets, tokens, and query-string API keys.
- Security headers and CSP are set in `next.config.js`.

## Historical API keys

If provider keys were ever committed, logged, bundled, or shared, the owner
must rotate them in the Plant.id, Pl@ntNet, and Perenual dashboards and update
the host environment. This repository does not contain live keys.

## Known limitations

- Without `TRUST_PROXY`, every client shares the `anonymous` rate-limit bucket.
  That is safer than trusting spoofable headers, but it is coarse.
- Origin checks allow requests that omit `Origin`, such as curl. Those callers
  remain rate limited.
- History is stored in the browser IndexedDB and is not encrypted by PlantOS.
- The on-device fallback loads model weights from third-party CDNs.

## Reporting

Report security concerns privately to the project maintainer rather than
posting exploit details in a public issue.
