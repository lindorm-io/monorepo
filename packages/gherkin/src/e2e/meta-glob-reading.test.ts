import { join } from "node:path";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { beforeAll, describe, expect, test } from "vitest";
import {
  BACKSLASH_FEATURES,
  BRACE_FEATURES,
  CLASS_FEATURES,
  EMPTY_FEATURES,
  NAMED_FEATURES,
  NEGATED_FEATURES,
  PIPE_FEATURES,
} from "../../meta-fixtures/glob-reading/settings.js";
import gherkin from "../eslint.js";
import type { MetaRunResult } from "./__fixtures__/spawn-vitest.js";
import {
  META_FIXTURES_DIRECTORY,
  runMetaFixture,
  runMetaFixtureOutput,
} from "./__fixtures__/spawn-vitest.js";

const ROOT = join(META_FIXTURES_DIRECTORY, "glob-reading");

const A_STEP = "the a step is read";
const MAIN_STEP = "the main step is read";

const notListed = (uris: Array<string>): string =>
  [
    "Feature file(s) not covered by the configured `features` patterns — they would never run:",
    ...uris.map((uri) => `  ${uri}`),
    "Configured patterns:",
  ].join("\n");

describe("meta-suite: `features` read as the lint rule lists it", () => {
  describe.each([
    {
      config: "vitest.backslash.config.ts",
      label: "a `\\`-separated glob",
      orphans: ["src/a.feature", "src/main.feature"],
    },
    {
      config: "vitest.pipe.config.ts",
      label: "a top-level `|`",
      orphans: ["src/a.feature", "src/main.feature"],
    },
    {
      config: "vitest.empty.config.ts",
      label: "`features: []`",
      orphans: ["src/a.feature", "src/main.feature"],
    },
    {
      config: "vitest.negated.config.ts",
      label: "a `!` pattern",
      orphans: ["src/a.feature"],
    },
  ])("$label", ({ config, orphans }) => {
    let output = "";

    beforeAll(() => {
      output = runMetaFixtureOutput("glob-reading", ["--config", config]);
    }, 180_000);

    test("should fail startup with feature_not_included, naming exactly the walked files the listing lacks", () => {
      expect(output).toContain("code: 'feature_not_included'");
      expect(output).toContain(notListed(orphans));
    });

    test("should never reach the reporter", () => {
      expect(output).not.toContain("Test Files");
    });
  });

  describe("a brace set, the alternatives `features` reads", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("glob-reading");
    }, 180_000);

    test("should run every file the brace set lists", () => {
      expect(result.output).not.toContain("feature_not_included");
      expect(result.summary.testFiles).toBe("2 passed (2)");
      expect(result.summary.tests).toBe("2 passed (2)");
    });
  });

  describe("a `[!x]` character class only tinyglobby's reading lists", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("glob-reading", ["--config", "vitest.class.config.ts"]);
    }, 180_000);

    test("should run the tagged scenario — its file is listed, so its tag is declared", () => {
      expect(result.output).toContain("✓ src/a.feature > a > a runs");
      expect(result.summary.testFiles).toBe("2 passed (2)");
      expect(result.summary.tests).toBe("2 passed (2)");
    });

    test("should raise no refusal and no undeclared-tag error", () => {
      expect(result.output).not.toContain("feature_not_included");
      expect(result.output).not.toContain('cannot apply "');
      expect(result.output).not.toContain("is not defined in the configuration");
    });
  });

  describe("feature_not_collected beside a pattern that lists nothing on its own", () => {
    let output = "";

    beforeAll(() => {
      output = runMetaFixtureOutput("glob-reading", [
        "--config",
        "vitest.named.config.ts",
      ]);
    }, 180_000);

    test("should name beside each file the first pattern whose own listing holds it", () => {
      expect(output).toContain("code: 'feature_not_collected'");
      expect(output).toContain("  src/a.feature (matches: src/**/*.feature)");
      expect(output).toContain("  src/main.feature (matches: src/**/*.feature)");
      expect(output).not.toContain("(matches: src\\**\\*.feature)");
    });

    test("should never reach the reporter", () => {
      expect(output).not.toContain("Test Files");
    });
  });

  describe("a walked feature file `features` does not list, carrying an illegal tag name", () => {
    let output = "";

    beforeAll(() => {
      output = runMetaFixtureOutput("glob-reading-tags");
    }, 180_000);

    test("should fail startup with feature_not_included naming it — its tags are never read", () => {
      expect(output).toContain("code: 'feature_not_included'");
      expect(output).toContain(notListed(["src/a.feature"]));
      expect(output).not.toContain("invalid_tag_name");
    });

    test("should never reach the reporter", () => {
      expect(output).not.toContain("Test Files");
    });
  });

  describe("gherkin/no-unreached-step given the same `features`", () => {
    const STEPS = [
      'import { Binding, Given } from "@lindorm/gherkin";',
      "",
      "@Binding()",
      "export class GlobReadingSteps {",
      `  @Given("${A_STEP}") a(): void {}`,
      `  @Given("${MAIN_STEP}") main(): void {}`,
      "}",
    ].join("\n");

    const unreached = (step: string): string =>
      `No scenario step in the feature files matches "${step}".`;

    const lintSteps = async (features: Array<string>): Promise<Array<string>> => {
      const eslint = new ESLint({
        cwd: ROOT,
        overrideConfig: [
          { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
          {
            files: ["**/*.ts"],
            plugins: { gherkin },
            rules: { "gherkin/no-unreached-step": ["error", { features }] },
          },
        ],
        overrideConfigFile: true,
      });
      const [result] = await eslint.lintText(STEPS, {
        filePath: join(ROOT, "steps", "lint.steps.ts"),
      });

      return result.messages.map(({ message }) => message);
    };

    test.each([
      {
        features: BACKSLASH_FEATURES,
        label: "a `\\`-separated glob",
        unread: [A_STEP, MAIN_STEP],
      },
      { features: PIPE_FEATURES, label: "a top-level `|`", unread: [A_STEP, MAIN_STEP] },
      { features: EMPTY_FEATURES, label: "`features: []`", unread: [A_STEP, MAIN_STEP] },
      { features: NEGATED_FEATURES, label: "a `!` pattern", unread: [A_STEP] },
      { features: CLASS_FEATURES, label: "a character class", unread: [] },
      { features: BRACE_FEATURES, label: "a brace set", unread: [] },
      {
        features: NAMED_FEATURES,
        label: "a `\\`-separated glob beside a listing one",
        unread: [],
      },
    ])(
      "should report under $label the steps of exactly the files the plugin refuses with feature_not_included",
      async ({ features, unread }) => {
        await expect(lintSteps(features)).resolves.toEqual(unread.map(unreached));
      },
    );
  });
});
