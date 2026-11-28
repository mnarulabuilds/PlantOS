/** @jest-environment node */
import { resetRateLimiters } from "../../../src/server/rateLimit";
import { POST } from "./route";

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/telemetry", { method: "POST", body, headers }));

describe("POST /api/telemetry", () => {
  beforeEach(() => resetRateLimiters());

  it("accepts known event types", async () => {
    expect((await post(JSON.stringify({ type: "web-vital", name: "LCP", value: 1200, id: "v1" }))).status).toBe(204);
  });

  it("rejects bad payloads, oversize bodies, and cross-origin posts", async () => {
    expect((await post("{not json")).status).toBe(400);
    expect((await post(JSON.stringify({ type: "hack" }))).status).toBe(400);
    expect((await post("x".repeat(9000))).status).toBe(413);
    expect((await post("{}", { origin: "https://evil.test", host: "localhost" })).status).toBe(403);
  });
});
