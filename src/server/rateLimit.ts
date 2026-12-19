import "server-only";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Fixed-window, in-memory rate limiter keyed by client identifier.
 *
 * This protects a single server instance. On serverless or multi-instance
 * deployments, replace the Map with a shared store (Redis/Upstash) behind the
 * same interface. Client keys come from `clientKey()`, which ignores
 * `x-forwarded-for` unless `TRUST_PROXY` is enabled.
 */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 10_000,
  ) {}

  check(key: string): RateLimitResult {
    const now = this.now();
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(key, window);
      this.prune(now);
    }
    window.count += 1;
    const allowed = window.count <= this.limit;
    return {
      allowed,
      remaining: Math.max(0, this.limit - window.count),
      retryAfterSeconds: allowed ? 0 : Math.ceil((window.resetAt - now) / 1000),
    };
  }

  private prune(now: number): void {
    if (this.windows.size <= this.maxKeys) return;
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }
}

const limiters = new Map<string, RateLimiter>();

export function getRateLimiter(name: string, limitPerMinute: number): RateLimiter {
  const id = `${name}:${limitPerMinute}`;
  let limiter = limiters.get(id);
  if (!limiter) {
    limiter = new RateLimiter(limitPerMinute, 60_000);
    limiters.set(id, limiter);
  }
  return limiter;
}

export function resetRateLimiters(): void {
  limiters.clear();
}
