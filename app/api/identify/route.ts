import { AppError, InvalidImageError, RateLimitError } from "../../../src/lib/errors";
import { jsonError, jsonOk } from "../../../src/server/apiResponse";
import { getServerConfig } from "../../../src/server/config";
import { identifyWithProviders } from "../../../src/server/identificationService";
import { inspectImage, SERVER_MAX_IMAGE_BYTES } from "../../../src/server/imageInspection";
import { getIdentificationProviders } from "../../../src/server/providers/registry";
import { getRateLimiter } from "../../../src/server/rateLimit";
import { assertSameOrigin, clientKey } from "../../../src/server/requestGuards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/identify — multipart form with a single `image` field.
 * The image is validated, forwarded to the configured providers, and then
 * discarded: nothing is written to disk or a database.
 */
export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const config = getServerConfig();
    assertSameOrigin(request, config.allowedOrigins);

    const limit = getRateLimiter("identify", config.identifyRateLimitPerMinute).check(clientKey(request));
    if (!limit.allowed) throw new RateLimitError(limit.retryAfterSeconds);

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader === null || contentLengthHeader.trim() === "") {
      throw new AppError("A Content-Length header is required for image uploads.", {
        code: "BAD_REQUEST",
        status: 411,
      });
    }
    if (!/^\d+$/.test(contentLengthHeader.trim())) {
      throw new AppError("Content-Length must be a non-negative integer.", {
        code: "BAD_REQUEST",
        status: 400,
      });
    }
    const contentLength = Number(contentLengthHeader);
    if (contentLength > SERVER_MAX_IMAGE_BYTES + 64 * 1024) {
      throw new InvalidImageError("Image must be 10 MB or smaller.", 413);
    }

    let uploaded: FormDataEntryValue | null;
    try {
      uploaded = (await request.formData()).get("image");
    } catch {
      throw new AppError("Send a valid multipart image upload.", { code: "BAD_REQUEST", status: 400 });
    }
    if (!(uploaded instanceof File)) throw new InvalidImageError("An image file is required.");
    if (uploaded.size > SERVER_MAX_IMAGE_BYTES) {
      throw new InvalidImageError("Image must be 10 MB or smaller.", 413);
    }

    const bytes = new Uint8Array(await uploaded.arrayBuffer());
    const info = inspectImage(bytes, uploaded.type || undefined);

    const result = await identifyWithProviders(
      getIdentificationProviders(config),
      { bytes, type: info.type },
      { signal: request.signal, requestId },
    );
    return jsonOk(result, { headers: { "X-Request-Id": requestId } });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
