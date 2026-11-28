const nextJest = require("next/jest");

const createJestConfig = nextJest({ dir: "./" });

module.exports = createJestConfig({
  testEnvironment: "jsdom",
  testPathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/node_modules/"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    "^server-only$": "<rootDir>/test/serverOnlyMock.ts",
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "app/**/*.{ts,tsx}",
    "!**/*.d.ts",
    "!src/components/Scenery/**",
  ],
  coverageThreshold: {
    "./src/features/identification/imageValidation.ts": { branches: 85, lines: 90 },
    "./src/server/providers/": { branches: 70, lines: 80 },
    "./src/lib/confidence.ts": { branches: 80, lines: 90 },
  },
});
