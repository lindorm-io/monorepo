import { rm } from "node:fs/promises";
import { join } from "node:path";
import { configDefaults } from "vitest/config";
import { afterEach, describe, expect, test, vi } from "vitest";
import { capture, createTree } from "../../__fixtures__/test-helpers.js";
import { listFeatureFiles } from "../features/list-feature-files.js";
import { assertFeaturesCollected } from "./assert-features-collected.js";

vi.mock("../features/list-feature-files.js", { spy: true });

const ROOT = "/repo/pkg";

describe("assertFeaturesCollected", () => {
  const roots: Array<string> = [];

  const plantTree = async (files: Record<string, string>): Promise<string> => {
    const root = await createTree(files);
    roots.push(root);

    return root;
  };

  afterEach(async () => {
    for (const root of roots.splice(0)) {
      await rm(root, { force: true, recursive: true });
    }
  });

  test("should stay silent when every feature file matches an include pattern", () => {
    const files = [`${ROOT}/src/features/a.feature`, `${ROOT}/src/b.feature`];

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*.test.ts", "src/**/*.feature"],
        listed: new Set(files),
        matchDirectory: ROOT,
        root: ROOT,
      }),
    ).not.toThrow();
  });

  test("should count a BROADER include glob as collected", () => {
    const files = [`${ROOT}/src/features/a.feature`];

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*"],
        listed: new Set(files),
        matchDirectory: ROOT,
        root: ROOT,
      }),
    ).not.toThrow();
  });

  test("should read a lane-suffixed include as its cadence-independent family", () => {
    // The integration/weekly lanes narrow include by SUFFIXING the feature
    // globs (vitest.config.base.mjs); a plain feature the lane correctly
    // leaves out is still collectable in its family and must not throw.
    const files = [
      `${ROOT}/src/plain.feature`,
      `${ROOT}/src/docker.integration.feature`,
      `${ROOT}/src/nightly.weekly.feature`,
    ];

    for (const lane of ["integration", "weekly"]) {
      expect(() =>
        assertFeaturesCollected({
          features: ["src/**/*.feature"],
          files,
          include: [`src/**/*.${lane}.test.ts`, `src/**/*.${lane}.feature`],
          listed: new Set(files),
          matchDirectory: ROOT,
          root: ROOT,
        }),
      ).not.toThrow();
    }
  });

  test("should ignore a file the listing lacks — the coverage guard's orphan", () => {
    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files: [`${ROOT}/stray/orphan.feature`],
        include: ["src/**/*.test.ts"],
        listed: new Set(),
        matchDirectory: ROOT,
        root: ROOT,
      }),
    ).not.toThrow();
  });

  test("should throw feature_not_collected for the include-overwrite accident", async () => {
    const root = await plantTree({
      "src/b.feature": "Feature: b\n",
      "src/features/a.feature": "Feature: a\n",
    });
    const files = [
      join(root, "src", "features", "a.feature"),
      join(root, "src", "b.feature"),
    ];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*.test.ts"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    );

    // The message lists only ROOT-RELATIVE paths and patterns, so it is
    // deterministic across machines and snapshot-safe; `data.root` is not.
    expect(error.message).toMatchSnapshot();
    expect(error.code).toBe("feature_not_collected");
    expect(error.data).toEqual({
      features: ["src/**/*.feature"],
      include: ["src/**/*.test.ts"],
      matchDirectory: ".",
      root,
      uncollected: [
        { pattern: "src/**/*.feature", uri: "src/features/a.feature" },
        { pattern: "src/**/*.feature", uri: "src/b.feature" },
      ],
    });
  });

  test("should name the features pattern the file actually matched", async () => {
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const files = [join(root, "src", "a.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["never/*.feature", "src/**/*.feature"],
        files,
        include: ["src/**/*.test.ts"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.data.uncollected).toEqual([
      { pattern: "src/**/*.feature", uri: "src/a.feature" },
    ]);
  });

  test("should throw for an EXPLICITLY empty include — vitest collects nothing, so nothing is collectable", async () => {
    // createFilter reads an empty include list as "match everything"; handed
    // through, the guard would fail OPEN on exactly the emptiest config.
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const files = [join(root, "src", "a.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: [],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.include).toEqual([]);
    expect(error.data.uncollected).toEqual([
      { pattern: "src/**/*.feature", uri: "src/a.feature" },
    ]);
  });

  test("should read test.include relative to vitest's match directory, never the root", () => {
    const files = [`${ROOT}/features/a.feature`];

    expect(() =>
      assertFeaturesCollected({
        features: ["features/**/*.feature"],
        files,
        include: ["*.feature"],
        listed: new Set(files),
        matchDirectory: `${ROOT}/features`,
        root: ROOT,
      }),
    ).not.toThrow();
  });

  test("should throw feature_not_collected for a covered feature outside the match directory — vitest never globs it", async () => {
    const root = await plantTree({
      "features/a.feature": "Feature: a\n",
      "src/b.feature": "Feature: b\n",
    });
    const files = [join(root, "features", "a.feature"), join(root, "src", "b.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["**/*.feature"],
        files,
        include: ["**/*.feature"],
        listed: new Set(files),
        matchDirectory: join(root, "features"),
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.uncollected).toEqual([
      { pattern: "**/*.feature", uri: "src/b.feature" },
    ]);
  });

  test("should name vitest's match directory, root-relative, and the outside-the-directory cause", async () => {
    const root = await plantTree({ "src/b.feature": "Feature: b\n" });
    const files = [join(root, "src", "b.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["**/*.feature"],
        files,
        include: ["**/*.feature"],
        listed: new Set(files),
        matchDirectory: join(root, "features"),
        root,
      }),
    );

    expect(error.data).toEqual({
      features: ["**/*.feature"],
      include: ["**/*.feature"],
      matchDirectory: "features",
      root,
      uncollected: [{ pattern: "**/*.feature", uri: "src/b.feature" }],
    });
    expect(error.message).toMatchSnapshot();
    expect(error.details).toMatchSnapshot();
  });

  test("should anchor `features` patterns at the root — only test.include is read from the match directory", async () => {
    const root = await plantTree({ "src/b.feature": "Feature: b\n" });
    const files = [join(root, "src", "b.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["*.feature"],
        listed: new Set(files),
        matchDirectory: join(root, "features"),
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.uncollected).toEqual([
      { pattern: "src/**/*.feature", uri: "src/b.feature" },
    ]);
  });

  test("should name a `**`-led `features` pattern by its own listing from the root", async () => {
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const features = ["**/../src/**/*.feature"];

    const error = capture(() =>
      assertFeaturesCollected({
        features,
        files: [join(root, "src", "a.feature")],
        include: ["other/*.feature"],
        listed: new Set(listFeatureFiles({ cwd: root, features })),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.uncollected).toEqual([
      { pattern: "**/../src/**/*.feature", uri: "src/a.feature" },
    ]);
  });

  test("should name the first `features` pattern whose own listing holds the file", async () => {
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const file = join(root, "src", "a.feature");

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src\\**\\*.feature", "src/**/*.feature"],
        files: [file],
        include: ["src/**/*.test.ts"],
        listed: new Set([file]),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.uncollected).toEqual([
      { pattern: "src/**/*.feature", uri: "src/a.feature" },
    ]);
  });

  test("should name the first of several `features` patterns whose own listings each hold the file", async () => {
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const file = join(root, "src", "a.feature");

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src/*.feature", "src/**/*.feature"],
        files: [file],
        include: ["src/**/*.test.ts"],
        listed: new Set([file]),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.uncollected).toStrictEqual([
      { pattern: "src/*.feature", uri: "src/a.feature" },
    ]);
  });

  test("should name no single pattern for a file only the patterns together list", async () => {
    const root = await plantTree({ "src/main.feature": "Feature: main\n" });
    const features = ["src/main.feature|src/other.feature", "src/**/*.wip.feature"];

    const error = capture(() =>
      assertFeaturesCollected({
        features,
        files: [join(root, "src", "main.feature")],
        include: ["src/**/*.test.ts"],
        listed: new Set(listFeatureFiles({ cwd: root, features })),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.uncollected).toStrictEqual([{ uri: "src/main.feature" }]);
    expect(error.message).toContain(
      "  src/main.feature (matches: `features` only as a whole)",
    );
  });

  test("should list no single pattern while every listed file is collected", () => {
    vi.mocked(listFeatureFiles).mockClear();

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files: [`${ROOT}/src/a.feature`],
        include: ["src/**/*.feature"],
        listed: new Set([`${ROOT}/src/a.feature`]),
        matchDirectory: ROOT,
        root: ROOT,
      }),
    ).not.toThrow();
    expect(listFeatureFiles).not.toHaveBeenCalled();
  });

  test("should substitute vitest's default include when none was configured", () => {
    // Absent include = vitest's own default test globs, which can never match
    // a `.feature` path — and the error must name the list vitest uses.
    const files = [`${ROOT}/src/a.feature`];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        listed: new Set(files),
        matchDirectory: ROOT,
        root: ROOT,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.include).toEqual(configDefaults.include);
  });
});
