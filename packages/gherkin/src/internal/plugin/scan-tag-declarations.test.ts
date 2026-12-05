import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { captureAsync } from "../../__fixtures__/test-helpers.js";
import { scanTagDeclarations } from "./scan-tag-declarations.js";
import { walkFeatureFiles } from "./walk-feature-files.js";

describe("scanTagDeclarations", () => {
  let root: string;

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "gherkin-scan-tags-"));
    await mkdir(join(root, "src"), { recursive: true });
    await mkdir(join(root, "outside"), { recursive: true });

    await writeFile(
      join(root, "src", "a.feature"),
      [
        "@lane",
        "Feature: a",
        "",
        "  @smoke",
        "  Scenario: s",
        "    Given a step",
        "    Then a check holds",
      ].join("\n"),
    );
    await writeFile(
      join(root, "src", "b.feature"),
      [
        "@lane",
        "Feature: b",
        "",
        "  @slow",
        "  Scenario: s",
        "    Given a step",
        "    Then a check holds",
      ].join("\n"),
    );
    await writeFile(join(root, "src", "broken.feature"), "not gherkin at all\n");
    await writeFile(
      join(root, "outside", "c.feature"),
      [
        "@never-scanned",
        "Feature: c",
        "",
        "  Scenario: s",
        "    Given a step",
        "    Then a check holds",
      ].join("\n"),
    );
  });

  afterAll(async () => {
    await rm(root, { force: true, recursive: true });
  });

  test("should return the union across files, stripped and deduplicated across files", async () => {
    await expect(
      scanTagDeclarations({
        declared: [],
        features: ["src/**/*.feature"],
        listed: [],
        root,
        walked: await walkFeatureFiles(root),
      }),
    ).resolves.toEqual([{ name: "lane" }, { name: "smoke" }, { name: "slow" }]);
  });

  test("should skip names the user config already declares — vitest rejects a duplicate declaration", async () => {
    await expect(
      scanTagDeclarations({
        declared: ["lane", "unrelated"],
        features: ["src/**/*.feature"],
        listed: [],
        root,
        walked: await walkFeatureFiles(root),
      }),
    ).resolves.toEqual([{ name: "smoke" }, { name: "slow" }]);
  });

  test("should scan only files the features patterns cover", async () => {
    const names = (
      await scanTagDeclarations({
        declared: [],
        features: ["src/**/*.feature"],
        listed: [],
        root,
        walked: await walkFeatureFiles(root),
      })
    ).map((tag) => tag.name);

    expect(names).not.toContain("never-scanned");
  });

  test("should return nothing for a root whose features carry no tags", async () => {
    await expect(
      scanTagDeclarations({
        declared: [],
        features: ["outside/none/*.feature"],
        listed: [],
        root,
        walked: await walkFeatureFiles(root),
      }),
    ).resolves.toEqual([]);
  });

  test("should reject a parser-legal tag whose vitest NAME is invalid, anchored to its feature line", async () => {
    // Vitest rejects `issue(1234)` at config resolution — before any
    // transform — with a stack naming no file, so this scan is the only
    // place the authoring error can still be anchored.
    const invalid = join(root, "src", "invalid-name.feature");

    await writeFile(
      invalid,
      [
        "Feature: invalid",
        "",
        "  @issue(1234)",
        "  Scenario: s",
        "    Given a step",
        "    Then a check holds",
      ].join("\n"),
    );

    try {
      const walked = await walkFeatureFiles(root);
      const error = await captureAsync(() =>
        scanTagDeclarations({
          declared: [],
          features: ["src/**/*.feature"],
          listed: [],
          root,
          walked,
        }),
      );

      expect(error.code).toBe("invalid_tag_name");
      expect(error.message).toContain("Invalid tag name");
      expect(error.message).toContain("  @issue(1234)");
      expect(error.message).toContain("at src/invalid-name.feature:3:3");
    } finally {
      await rm(invalid, { force: true });
    }
  });

  test("should declare the tags of a listed file outside the walk", async () => {
    const draft = join(root, ".drafts", "d.feature");

    await mkdir(dirname(draft), { recursive: true });
    await writeFile(
      draft,
      ["@draft", "Feature: d", "", "  Scenario: s", "    Given a step"].join("\n"),
    );

    try {
      await expect(
        scanTagDeclarations({
          declared: [],
          features: ["src/**/*.feature", ".drafts/*.feature"],
          listed: [draft],
          root,
          walked: await walkFeatureFiles(root),
        }),
      ).resolves.toEqual([
        { name: "lane" },
        { name: "smoke" },
        { name: "slow" },
        { name: "draft" },
      ]);
    } finally {
      await rm(dirname(draft), { force: true, recursive: true });
    }
  });

  test("should reject an illegal tag name in a listed file outside the walk, anchored to its root-relative path", async () => {
    const draft = join(root, ".drafts", "d.feature");

    await mkdir(dirname(draft), { recursive: true });
    await writeFile(
      draft,
      ["Feature: d", "", "  @issue(1234)", "  Scenario: s", "    Given a step"].join(
        "\n",
      ),
    );

    try {
      const walked = await walkFeatureFiles(root);
      const error = await captureAsync(() =>
        scanTagDeclarations({
          declared: [],
          features: ["src/**/*.feature", ".drafts/*.feature"],
          listed: [draft],
          root,
          walked,
        }),
      );

      expect(error.code).toBe("invalid_tag_name");
      expect(error.message).toContain("  @issue(1234)");
      expect(error.message).toContain("at .drafts/d.feature:3:3");
    } finally {
      await rm(dirname(draft), { force: true, recursive: true });
    }
  });

  test("should report the first listed file in code-unit order when several carry an illegal tag name", async () => {
    // Code-unit order puts `B` before `a`; locale collation would not.
    const lower = join(root, ".drafts", "a.feature");
    const upper = join(root, ".drafts", "B.feature");
    const invalid = [
      "@issue(1234)",
      "Feature: d",
      "",
      "  Scenario: s",
      "    Given a step",
    ];

    await mkdir(dirname(lower), { recursive: true });
    await writeFile(lower, invalid.join("\n"));
    await writeFile(upper, invalid.join("\n"));

    try {
      const error = await captureAsync(() =>
        scanTagDeclarations({
          declared: [],
          features: [".drafts/*.feature"],
          listed: [lower, upper],
          root,
          walked: [],
        }),
      );

      expect(error.code).toBe("invalid_tag_name");
      expect(error.message).toContain("at .drafts/B.feature:1:1");
    } finally {
      await rm(dirname(lower), { force: true, recursive: true });
    }
  });

  test("should read only the files it is handed — a file left out is neither validated nor declared", async () => {
    const parked = join(root, "src", "parked.feature");

    await writeFile(
      parked,
      [
        "@issue(154) @parked",
        "Feature: parked",
        "",
        "  Scenario: s",
        "    Given a step",
        "    Then a check holds",
      ].join("\n"),
    );

    try {
      const walked = (await walkFeatureFiles(root)).filter((file) => file !== parked);

      await expect(
        scanTagDeclarations({
          declared: [],
          features: ["src/**/*.feature"],
          listed: [],
          root,
          walked,
        }),
      ).resolves.toEqual([{ name: "lane" }, { name: "smoke" }, { name: "slow" }]);
    } finally {
      await rm(parked, { force: true });
    }
  });
});
