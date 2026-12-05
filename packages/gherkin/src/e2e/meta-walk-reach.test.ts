import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { COVERED_FEATURES, FEATURES } from "../../meta-fixtures/walk-reach/settings.js";
import gherkin from "../eslint.js";
import type { MetaRunResult } from "./__fixtures__/spawn-vitest.js";
import {
  META_FIXTURES_DIRECTORY,
  runMetaFixture,
  runMetaFixtureOutput,
  runVitestChild,
} from "./__fixtures__/spawn-vitest.js";

const ROOT = join(META_FIXTURES_DIRECTORY, "walk-reach");
const LINKED_DIRECTORY = join(ROOT, "linked");
const LINKED_FILE = join(ROOT, "features", "linked.feature");
const LINKED_ROOT = join(META_FIXTURES_DIRECTORY, "walk-reach-linked-root");

const DRAFT_STEPS = [
  "the dot-named draft is read",
  "the dist draft is read",
  "the coverage draft is read",
  "the linked draft is read",
  "the outside draft is read",
];

const PLANTED_DRAFTS = [
  { directory: "dist", step: "the dist draft is read", tag: "@dist" },
  { directory: "coverage", step: "the coverage draft is read", tag: "@coverage" },
];

const refusal = (uri: string): string =>
  `GherkinError: Feature file ${uri} runs under vitest, but no configured \`features\` pattern covers it (feature_not_included).`;

beforeAll(async () => {
  await rm(LINKED_FILE, { force: true });
  await rm(LINKED_DIRECTORY, { force: true });
  await symlink("../walk-reach-outside/linked", LINKED_DIRECTORY, "dir");
  await rm(LINKED_ROOT, { force: true });
  await symlink("walk-reach", LINKED_ROOT, "dir");

  for (const { directory, step, tag } of PLANTED_DRAFTS) {
    await mkdir(join(ROOT, directory), { recursive: true });
    await writeFile(
      join(ROOT, directory, "draft.feature"),
      [
        tag,
        `Feature: ${directory} draft`,
        "",
        `  Scenario: a draft under ${directory} runs`,
        `    Given ${step}`,
        "    Then the feature ran",
      ].join("\n"),
    );
  }
});

afterAll(async () => {
  await rm(LINKED_DIRECTORY, { force: true });
  await rm(LINKED_ROOT, { force: true });

  for (const { directory } of PLANTED_DRAFTS) {
    await rm(join(ROOT, directory), { force: true, recursive: true });
  }
});

describe("meta-suite: feature files outside the startup walk", () => {
  describe("test.include reaching drafts no `features` pattern covers", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("walk-reach");
    }, 180_000);

    test("should refuse each draft with feature_not_included, named root-relative", () => {
      for (const uri of [
        ".drafts/draft.feature",
        "dist/draft.feature",
        "coverage/draft.feature",
        "../walk-reach-outside/outside.feature",
      ]) {
        expect(result.output).toContain(refusal(uri));
      }
    });

    test("should name a draft under a symbolically linked directory by its target's real path, the path vitest hands the transform hook", () => {
      expect(result.output).toContain(
        refusal("../walk-reach-outside/linked/draft.feature"),
      );
      expect(result.output).toContain("File: ../walk-reach-outside/linked/draft.feature");
      expect(result.output).not.toContain(refusal("linked/draft.feature"));
      expect(result.output).not.toContain("File: linked/draft.feature");
    });

    test("should refuse before vitest's strict tag check — no undeclared-tag error", () => {
      expect(result.output).not.toContain('cannot apply "');
      expect(result.output).not.toContain("is not defined in the configuration");
    });

    test("should still run the covered feature file", () => {
      expect(result.output).toContain(
        "✓ features/main.feature > walk reach > a covered feature runs",
      );
    });

    test("should print exact totals — each refused draft one failed file", () => {
      expect(result.summary.testFiles).toBe("5 failed | 1 passed (6)");
      expect(result.summary.tests).toBe("1 passed (1)");
    });
  });

  describe("`features` naming every draft vitest runs", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("walk-reach", ["--config", "vitest.covered.config.ts"]);
    }, 180_000);

    test("should run every draft — the tag scan declares the tags of each listed file", () => {
      expect(result.summary.testFiles).toBe("6 passed (6)");
      expect(result.summary.tests).toBe("6 passed (6)");
    });

    test("should raise no refusal and no undeclared-tag error", () => {
      expect(result.output).not.toContain("feature_not_included");
      expect(result.output).not.toContain('cannot apply "');
      expect(result.output).not.toContain("is not defined in the configuration");
    });
  });

  describe("a feature file that is itself a symbolic link, inside a covered directory, to a file `features` does not cover", () => {
    let result: MetaRunResult;

    beforeAll(async () => {
      await symlink("../../walk-reach-outside/outside.feature", LINKED_FILE, "file");

      result = runMetaFixture("walk-reach", ["--config", "vitest.linked-file.config.ts"]);
    }, 180_000);

    afterAll(async () => {
      await rm(LINKED_FILE, { force: true });
    });

    test("should refuse it at compile time by its target's real path, the path vitest hands the transform hook, never by its link path", () => {
      expect(result.output).toContain(refusal("../walk-reach-outside/outside.feature"));
      expect(result.output).toContain("File: ../walk-reach-outside/outside.feature");
      expect(result.output).not.toContain(refusal("features/linked.feature"));
      expect(result.output).not.toContain("File: features/linked.feature");
    });

    test("should pass startup by its link path — exact totals: the linked file one failed file, the covered feature run", () => {
      expect(result.summary.testFiles).toBe("1 failed | 1 passed (2)");
      expect(result.summary.tests).toBe("1 passed (1)");
    });
  });

  describe("a root reached through a symbolic link", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runVitestChild(META_FIXTURES_DIRECTORY, [
        "--root",
        "walk-reach-linked-root",
        "--config",
        "vitest.linked-root.config.ts",
      ]);
    }, 180_000);

    test("should run every covered feature file — the real path vite hands the transform hook is named under the linked root", () => {
      expect(result.output).not.toContain("feature_not_included");
      expect(result.summary.testFiles).toBe("2 passed (2)");
      expect(result.summary.tests).toBe("2 passed (2)");
    });
  });

  describe("gherkin/no-unreached-step given the same `features`", () => {
    const STEPS = [
      'import { Binding, Given } from "@lindorm/gherkin";',
      "",
      "@Binding()",
      "export class DraftSteps {",
      ...DRAFT_STEPS.map((step, index) => `  @Given("${step}") draft${index}(): void {}`),
      "}",
    ].join("\n");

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
        filePath: join(ROOT, "steps", "drafts.steps.ts"),
      });

      return result.messages.map(({ message }) => message);
    };

    test("should read every draft the covering `features` names — no step unreached", async () => {
      await expect(lintSteps(COVERED_FEATURES)).resolves.toEqual([]);
    });

    test("should report each draft's step under `features` that leaves the drafts out", async () => {
      await expect(lintSteps(FEATURES)).resolves.toEqual(
        DRAFT_STEPS.map(
          (step) => `No scenario step in the feature files matches "${step}".`,
        ),
      );
    });
  });

  describe("`features` listing a file outside the walk with an illegal tag name", () => {
    let output = "";

    beforeAll(() => {
      output = runMetaFixtureOutput("walk-reach", [
        "--config",
        "vitest.invalid-tag.config.ts",
      ]);
    }, 180_000);

    test("should die at startup with invalid_tag_name, anchored to the listed file's tag line", () => {
      expect(output).toContain("code: 'invalid_tag_name'");
      expect(output).toContain("  @issue(1234)");
      expect(output).toContain("at ../walk-reach-outside/invalid.feature:3:3");
    });

    test("should never reach the reporter", () => {
      expect(output).not.toContain("Test Files");
    });
  });

  describe("a `**`-led `features` pattern", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("walk-reach", ["--config", "vitest.globstar.config.ts"]);
    }, 180_000);

    test("should start at the root — `**/*.feature` refuses a file above it", () => {
      expect(result.output).toContain(refusal("../walk-reach-outside/outside.feature"));
      expect(result.output).not.toContain("is not defined in the configuration");
    });

    test("should print exact totals — the file above the root one failed file", () => {
      expect(result.summary.testFiles).toBe("1 failed | 1 passed (2)");
      expect(result.summary.tests).toBe("1 passed (1)");
    });
  });

  describe("a `**`-led `features` pattern holding `../`", () => {
    let result: MetaRunResult;

    beforeAll(() => {
      result = runMetaFixture("walk-reach", [
        "--config",
        "vitest.globstar-segments.config.ts",
      ]);
    }, 180_000);

    test("should cover what the lint rule lists for it, read from the root", () => {
      expect(result.output).not.toContain("feature_not_included");
      expect(result.summary.testFiles).toBe("1 passed (1)");
      expect(result.summary.tests).toBe("1 passed (1)");
    });
  });
});
