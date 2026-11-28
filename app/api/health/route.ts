import { jsonOk } from "../../../src/server/apiResponse";
import { getServerConfig } from "../../../src/server/config";
import { providerStatus } from "../../../src/server/providers/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health — liveness plus provider configuration. Deliberately does
 * not call providers (that would spend paid quota on every probe).
 */
export async function GET() {
  const providers = providerStatus(getServerConfig());
  const identificationAvailable = providers.plantId.configured || providers.plantNet.configured;
  return jsonOk({
    status: identificationAvailable ? "ok" : "degraded",
    version: process.env.npm_package_version ?? "unknown",
    time: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    providers,
  });
}
