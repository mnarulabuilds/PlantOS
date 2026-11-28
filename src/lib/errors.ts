/**
 * Application error hierarchy, shared by client and server. Every error has a
 * stable `code` that crosses the API boundary, so the client can rebuild a
 * typed error from a JSON response.
 */

export type AppErrorCode =
  | "INVALID_IMAGE"
  | "CAMERA_PERMISSION"
  | "CAMERA_UNAVAILABLE"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_NOT_CONFIGURED"
  | "DETECTION_NOT_FOUND"
  | "RATE_LIMITED"
  | "FORBIDDEN"
  | "BAD_REQUEST"
  | "OFFLINE"
  | "CANCELLED"
  | "UNKNOWN";

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    options: { code?: AppErrorCode; status?: number; retryable?: boolean; cause?: unknown } = {},
  ) {
    super(message);
    this.name = new.target.name;
    this.code = options.code ?? "UNKNOWN";
    this.status = options.status ?? 500;
    this.retryable = options.retryable ?? false;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }

  toJSON() {
    return { error: this.message, code: this.code, retryable: this.retryable };
  }
}

export class InvalidImageError extends AppError {
  constructor(message: string, status = 400) {
    super(message, { code: "INVALID_IMAGE", status });
  }
}

export class CameraPermissionError extends AppError {
  constructor(
    message = "Camera access was blocked. Allow camera access in your browser settings, or upload a photo instead.",
  ) {
    super(message, { code: "CAMERA_PERMISSION", status: 403 });
  }
}

export class CameraUnavailableError extends AppError {
  constructor(message: string) {
    super(message, { code: "CAMERA_UNAVAILABLE", status: 503 });
  }
}

export class ProviderUnavailableError extends AppError {
  constructor(message = "Plant identification is temporarily unavailable. Please try again.", cause?: unknown) {
    super(message, { code: "PROVIDER_UNAVAILABLE", status: 502, retryable: true, cause });
  }
}

export class ProviderNotConfiguredError extends AppError {
  constructor(message = "No identification provider is configured on the server.") {
    super(message, { code: "PROVIDER_NOT_CONFIGURED", status: 503 });
  }
}

export class DetectionNotFoundError extends AppError {
  constructor(message = "No plant could be identified in this image.") {
    super(message, { code: "DETECTION_NOT_FOUND", status: 404 });
  }
}

export class RateLimitError extends AppError {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super("Too many requests. Please wait a moment and try again.", {
      code: "RATE_LIMITED",
      status: 429,
      retryable: true,
    });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class CancelledError extends AppError {
  constructor() {
    super("Identification was cancelled.", { code: "CANCELLED", status: 499 });
  }
}

export class OfflineError extends AppError {
  constructor() {
    super("You are offline. Connect to the internet to identify plants.", {
      code: "OFFLINE",
      status: 0,
      retryable: true,
    });
  }
}

const CODE_TO_ERROR: Partial<Record<AppErrorCode, (message: string) => AppError>> = {
  INVALID_IMAGE: (m) => new InvalidImageError(m),
  PROVIDER_UNAVAILABLE: (m) => new ProviderUnavailableError(m),
  PROVIDER_NOT_CONFIGURED: (m) => new ProviderNotConfiguredError(m),
  DETECTION_NOT_FOUND: (m) => new DetectionNotFoundError(m),
};

/** Rebuild a typed error from an API error body. */
export function errorFromResponse(status: number, body: unknown): AppError {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const message = typeof record.error === "string" ? record.error : `Request failed (${status}).`;
  const code = typeof record.code === "string" ? (record.code as AppErrorCode) : "UNKNOWN";
  const build = CODE_TO_ERROR[code];
  if (build) return build(message);
  if (status === 429) return new RateLimitError(30);
  return new AppError(message, {
    code,
    status,
    retryable: typeof record.retryable === "boolean" ? record.retryable : status >= 500,
  });
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof DOMException && error.name === "AbortError") return new CancelledError();
  if (error instanceof Error) return new AppError(error.message, { cause: error });
  return new AppError("Something went wrong.");
}
