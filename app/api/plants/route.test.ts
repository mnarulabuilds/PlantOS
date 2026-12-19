/** @jest-environment node */
import { GET } from "./route";
import { resetRateLimiters } from "../../../src/server/rateLimit";

describe("GET /api/plants", () => {
  beforeEach(() => {
    delete process.env.PERENUAL_API_KEY;
    resetRateLimiters();
  });

  it("reuses the care endpoint contract", async () => {
    expect((await GET(new Request("http://localhost/api/plants"))).status).toBe(400);
    expect((await GET(new Request("http://localhost/api/plants?name=rose"))).status).toBe(503);
  });

  it("applies the same origin guard as /api/care", async () => {
    const response = await GET(
      new Request("http://localhost/api/plants?name=rose", {
        headers: { origin: "https://evil.test", host: "localhost" },
      }),
    );
    expect(response.status).toBe(403);
  });
});
