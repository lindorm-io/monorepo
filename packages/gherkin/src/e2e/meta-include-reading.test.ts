import { beforeAll, describe, expect, test } from "vitest";
import {
  BACKSLASH_INCLUDE,
  NEGATED_INCLUDE,
  PIPE_INCLUDE,
} from "../../meta-fixtures/include-reading/settings.js";
import type { MetaRunResult } from "./__fixtures__/spawn-vitest.js";
import { runMetaFixture, runMetaFixtureOutput } from "./__fixtures__/spawn-vitest.js";

const notCollected = (uris: Array<string>, include: Array<string>): string =>
  [
    "Feature file(s) matched by `features` but never collected by vitest's `test.include` — the run would stay green without them:",
    ...uris.map((uri) => `  ${uri} (matches: src/**/*.feature)`),
    "Resolved test.include, relative to `.`:",
    ...include.map((glob) => `  ${glob}`),
  ].join("\n");

describe("meta-suite: `test.include` read as vitest's startup collection lists it", () => {
  describe.each([
    {
      config: "vitest.backslash.config.ts",
      include: BACKSLASH_INCLUDE,
      label: "a `\\`-separated glob",
      uncollected: ["src/a.feature", "src/deep/b.feature", "src/main.feature"],
    },
    {
      config: "vitest.pipe.config.ts",
      include: PIPE_INCLUDE,
      label: "a top-level `|`",
      uncollected: ["src/a.feature", "src/deep/b.feature", "src/main.feature"],
    },
    {
      config: "vitest.negated.config.ts",
      include: NEGATED_INCLUDE,
      label: "a `!` glob",
      uncollected: ["src/main.feature"],
    },
  ])("$label", ({ config, include, uncollected }) => {
    let output = "";

    beforeAll(() => {
      output = runMetaFixtureOutput("include-reading", ["--config", config]);
    }, 180_000);

    test("should fail startup with feature_not_collected, naming exactly the walked files vitest's listing lacks", () => {
      expect(output).toContain("code: 'feature_not_collected'");
      expect(output).toContain(notCollected(uncollected, include));
    });

    test("should never reach the reporter", () => {
      expect(output).not.toContain("Test Files");
    });
  });

  describe.each([
    { config: "vitest.class.config.ts", label: "a `[!x]` character class" },
    { config: "vitest.trailing-slash.config.ts", label: "a trailing `/`" },
    {
      config: "vitest.parent-segment.config.ts",
      label: "an absolute glob with a `..` segment",
    },
    {
      config: "vitest.double-slash.config.ts",
      label: "an absolute glob with a doubled `/`",
    },
  ])("$label", ({ config }) => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("include-reading", ["--config", config]);
    }, 180_000);

    test("should run every feature file vitest's listing holds, with no refusal", () => {
      expect(result.output).not.toContain("feature_not_collected");
      expect(result.summary.testFiles).toBe("3 passed (3)");
      expect(result.summary.tests).toBe("3 passed (3)");
    });
  });

  describe("a `!` glob carrying a cadence suffix", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("include-reading");
    }, 180_000);

    test("should keep its suffix, so it drops no unsuffixed feature file", () => {
      expect(result.output).not.toContain("feature_not_collected");
      expect(result.summary.testFiles).toBe("3 passed (3)");
      expect(result.summary.tests).toBe("3 passed (3)");
    });
  });
});
