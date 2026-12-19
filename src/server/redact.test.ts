/** @jest-environment node */
import { redactSensitiveText } from "./redact";

describe("redactSensitiveText", () => {
  it("strips API keys from query strings and assignments", () => {
    expect(
      redactSensitiveText(
        "GET https://my-api.plantnet.org/v2/identify/all?api-key=super-secret&lang=en failed",
      ),
    ).toBe("GET https://my-api.plantnet.org/v2/identify/all?api-key=[redacted]&lang=en failed");
    expect(redactSensitiveText("https://perenual.com/api/species-list?key=abc123&q=rose")).toBe(
      "https://perenual.com/api/species-list?key=[redacted]&q=rose",
    );
    expect(redactSensitiveText("Api-Key: live-secret")).toBe("Api-Key: [redacted]");
  });
});
