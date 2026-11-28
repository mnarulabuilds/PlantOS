/** Minimal valid image headers for server-side inspection tests. */
export function pngBytes(width = 200, height = 150): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([73, 72, 68, 82], 12); // IHDR
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

export function jpegBytes(width = 200, height = 150): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0 (length 4)
    0xff, 0xc0, 0x00, 0x11, 0x08, // SOF0, length, precision
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  return bytes;
}

export function webpBytes(width = 200, height = 150): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(30);
  bytes.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
  bytes.set([..."WEBP"].map((c) => c.charCodeAt(0)), 8);
  bytes.set([..."VP8X"].map((c) => c.charCodeAt(0)), 12);
  const w = width - 1;
  const h = height - 1;
  bytes.set([w & 0xff, (w >> 8) & 0xff, (w >> 16) & 0xff], 24);
  bytes.set([h & 0xff, (h >> 8) & 0xff, (h >> 16) & 0xff], 27);
  return bytes;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export const plantIdFixture = {
  result: {
    is_plant: { binary: true, probability: 0.98 },
    classification: {
      suggestions: [
        {
          name: "Monstera deliciosa",
          probability: 0.91,
          details: {
            common_names: ["Swiss cheese plant", "Split-leaf philodendron"],
            taxonomy: { family: "Araceae", genus: "Monstera" },
            description: { value: "A tropical climbing plant." },
            image: { value: "https://plant-id.example/monstera.jpg" },
            url: "https://en.wikipedia.org/wiki/Monstera_deliciosa",
            edible_parts: ["fruit"],
            propagation_methods: ["cuttings"],
            synonyms: ["Philodendron pertusum"],
          },
        },
        { name: "Monstera adansonii", probability: 0.05, details: { common_names: null } },
      ],
    },
    is_healthy: { binary: false, probability: 0.3 },
    disease: { suggestions: [{ name: "Fungi", probability: 0.4, details: { non_harmful: false } }] },
  },
};

export const plantNetFixture = {
  results: [
    {
      score: 0.62,
      species: {
        scientificNameWithoutAuthor: "Bellis perennis",
        genus: { scientificNameWithoutAuthor: "Bellis" },
        family: { scientificNameWithoutAuthor: "Asteraceae" },
        commonNames: ["Common daisy"],
      },
      gbif: { id: "3117424" },
    },
  ],
};
