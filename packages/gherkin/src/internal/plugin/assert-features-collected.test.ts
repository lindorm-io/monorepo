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

  test("should stay silent when `test.include` lists every feature file", async () => {
    const root = await plantTree({
      "src/b.feature": "Feature: b\n",
      "src/features/a.feature": "Feature: a\n",
    });
    const files = [
      join(root, "src", "features", "a.feature"),
      join(root, "src", "b.feature"),
    ];

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*.test.ts", "src/**/*.feature"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    ).not.toThrow();
  });

  test("should count a BROADER include glob as collected", async () => {
    const root = await plantTree({ "src/features/a.feature": "Feature: a\n" });
    const files = [join(root, "src", "features", "a.feature")];

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    ).not.toThrow();
  });

  test("should read a lane-suffixed include as its cadence-independent family", async () => {
    // The integration/weekly lanes narrow include by SUFFIXING the feature
    // globs (vitest.config.base.mjs); a plain feature the lane correctly
    // leaves out is still collectable in its family and must not throw.
    const root = await plantTree({
      "src/docker.integration.feature": "Feature: docker\n",
      "src/nightly.weekly.feature": "Feature: nightly\n",
      "src/plain.feature": "Feature: plain\n",
    });
    const files = [
      join(root, "src", "plain.feature"),
      join(root, "src", "docker.integration.feature"),
      join(root, "src", "nightly.weekly.feature"),
    ];

    for (const lane of ["integration", "weekly"]) {
      expect(() =>
        assertFeaturesCollected({
          features: ["src/**/*.feature"],
          files,
          include: [`src/**/*.${lane}.test.ts`, `src/**/*.${lane}.feature`],
          listed: new Set(files),
          matchDirectory: root,
          root,
        }),
      ).not.toThrow();
    }
  });

  test("should list `test.include` as one set — a `!` glob drops what the others list, its cadence suffix kept", async () => {
    const root = await plantTree({
      "src/a.feature": "Feature: a\n",
      "src/b.weekly.feature": "Feature: b\n",
    });
    const files = [join(root, "src", "a.feature"), join(root, "src", "b.weekly.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*.feature", "!src/**/*.weekly.feature"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.include).toEqual(["src/**/*.feature", "!src/**/*.weekly.feature"]);
    expect(error.data.uncollected).toEqual([
      { pattern: "src/**/*.feature", uri: "src/b.weekly.feature" },
    ]);
  });

  test("should list a lane-suffixed include as written beside its family — a literal suffixed path stays collected", async () => {
    const root = await plantTree({ "src/c.weekly.feature": "Feature: c\n" });
    const files = [join(root, "src", "c.weekly.feature")];

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/c.weekly.feature"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    ).not.toThrow();
  });

  test("should widen a `!(`-led extglob, which tinyglobby lists as a positive glob", async () => {
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const files = [join(root, "src", "a.feature")];

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["!(features)/**/*.weekly.feature"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    ).not.toThrow();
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

  test("should collect nothing through a directory include — vitest does not expand it", async () => {
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const files = [join(root, "src", "a.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.code).toBe("feature_not_collected");
    expect(error.data.uncollected).toEqual([
      { pattern: "src/**/*.feature", uri: "src/a.feature" },
    ]);
  });

  test("should collect a dot-named feature file — vitest lists with `dot`", async () => {
    const root = await plantTree({ "src/.hidden.feature": "Feature: hidden\n" });
    const files = [join(root, "src", ".hidden.feature")];

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*.feature"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    ).not.toThrow();
  });

  test.each([["src\\**\\*.feature"], ["src/main.feature|src/x.feature"]])(
    "should refuse a feature file vitest's listing of `test.include` lacks, whatever the glob looks like: %j",
    async (glob) => {
      const root = await plantTree({ "src/main.feature": "Feature: main\n" });
      const files = [join(root, "src", "main.feature")];

      const error = capture(() =>
        assertFeaturesCollected({
          features: ["src/**/*.feature"],
          files,
          include: [glob],
          listed: new Set(files),
          matchDirectory: root,
          root,
        }),
      );

      expect(error.code).toBe("feature_not_collected");
      expect(error.data.uncollected).toEqual([
        { pattern: "src/**/*.feature", uri: "src/main.feature" },
      ]);
    },
  );

  test.each([
    { label: "a `[!x]` character class", toInclude: () => ["src/**/[!x]*.feature"] },
    { label: "a trailing `/`", toInclude: () => ["src/**/*.feature/"] },
    {
      label: "an absolute glob with a `..` segment",
      toInclude: (root: string) => [`${root}/x/../src/**/*.feature`],
    },
    {
      label: "an absolute glob with a doubled `/`",
      toInclude: (root: string) => [`${root}//src/**/*.feature`],
    },
  ])(
    "should collect every feature file vitest's listing of `test.include` holds: $label",
    async ({ toInclude }) => {
      const root = await plantTree({
        "src/a.feature": "Feature: a\n",
        "src/deep/b.feature": "Feature: b\n",
      });
      const files = [
        join(root, "src", "a.feature"),
        join(root, "src", "deep", "b.feature"),
      ];

      expect(() =>
        assertFeaturesCollected({
          features: ["src/**/*.feature"],
          files,
          include: toInclude(root),
          listed: new Set(files),
          matchDirectory: root,
          root,
        }),
      ).not.toThrow();
    },
  );

  test("should read test.include relative to vitest's match directory, never the root", async () => {
    const root = await plantTree({ "features/a.feature": "Feature: a\n" });
    const files = [join(root, "features", "a.feature")];

    expect(() =>
      assertFeaturesCollected({
        features: ["features/**/*.feature"],
        files,
        include: ["*.feature"],
        listed: new Set(files),
        matchDirectory: join(root, "features"),
        root,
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

  test("should list `test.include` once, as one set, and no single `features` pattern while every listed file is collected", async () => {
    const root = await plantTree({ "src/a.feature": "Feature: a\n" });
    const files = [join(root, "src", "a.feature")];

    vi.mocked(listFeatureFiles).mockClear();

    expect(() =>
      assertFeaturesCollected({
        features: ["src/**/*.feature"],
        files,
        include: ["src/**/*.test.ts", "src/**/*.feature"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    ).not.toThrow();
    expect(vi.mocked(listFeatureFiles).mock.calls).toEqual([
      [{ cwd: root, features: ["src/**/*.test.ts", "src/**/*.feature"] }],
    ]);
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

  test("should name the configured `test.include`, never the cadence families it lists", async () => {
    const root = await plantTree({ "other/x.feature": "Feature: x\n" });
    const files = [join(root, "other", "x.feature")];

    const error = capture(() =>
      assertFeaturesCollected({
        features: ["**/*.feature"],
        files,
        include: ["src/**/*.weekly.feature"],
        listed: new Set(files),
        matchDirectory: root,
        root,
      }),
    );

    expect(error.data.include).toEqual(["src/**/*.weekly.feature"]);
    expect(error.message.split("\n").slice(-2)).toEqual([
      "Resolved test.include, relative to `.`:",
      "  src/**/*.weekly.feature",
    ]);
  });
});
