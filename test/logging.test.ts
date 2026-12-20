import { logger } from "../src/server/logger";

it("redacts nested credentials, request URLs and log messages at every level", () => {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = "info";
  const outputs = (["log", "warn", "error"] as const).map((level) =>
    jest.spyOn(console, level).mockImplementation(() => {})
  );
  try {
    logger.debug("hidden");
    logger.info("Bearer private-value", { headers: { cookie: "private-value" }, password: "private-value" });
    logger.warn("request", { urls: ["https://test.invalid/?key=private-value"], count: 3 });
    const cyclic: Record<string, unknown> = { auth: "Authorization: Bearer private-value" };
    cyclic.self = cyclic;
    logger.error("error", { cyclic });
    for (const output of outputs) {
      expect(output).toHaveBeenCalledTimes(1);
      const line = output.mock.calls[0][0];
      expect(line).not.toContain("private-value");
      expect(line).toContain("[redacted]");
    }
  } finally {
    outputs.forEach((output) => output.mockRestore());
    if (previous === undefined) delete process.env.LOG_LEVEL;
    else process.env.LOG_LEVEL = previous;
  }
});
