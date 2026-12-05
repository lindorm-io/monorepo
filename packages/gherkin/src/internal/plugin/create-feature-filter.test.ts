import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { listFeatureFiles } from "../features/list-feature-files.js";
import { createFeatureFilter } from "./create-feature-filter.js";

describe("createFeatureFilter", () => {
  let tree: string;
  let root: string;
  let candidates: Array<string>;

  beforeAll(async () => {
    // A real path: fdir skips a symlinked directory whose target lies under the
    // target of a symlinked ancestor it crawled through, and macOS tmpdir() sits
    // under one.
    tree = await realpath(await mkdtemp(join(tmpdir(), "gherkin-feature-filter-")));
    root = join(tree, "src", "pkg");

    const files = [
      join(tree, "src", "x.feature"),
      join(root, "src", "a.feature"),
      join(root, "src", "deep", "src", "b.feature"),
      join(root, "other", "c.feature"),
      join(root, ".drafts", "d.feature"),
      join(tree, "outside", "e.feature"),
    ];

    for (const file of files) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, "Feature: f\n");
    }

    await symlink(join(tree, "outside"), join(root, "src", "linked"), "dir");

    candidates = [...files, join(root, "src", "linked", "e.feature")];
  });

  afterAll(async () => {
    await rm(tree, { force: true, recursive: true });
  });

  test.each([
    "**/*.feature",
    "**/src/**/*.feature",
    "**/./src/**/*.feature",
    "**//src/**/*.feature",
    "**/../src/**/*.feature",
    "**/../../x.feature",
  ])(
    "should cover what listFeatureFiles lists for a `**`-led glob, read from the root: %s",
    (glob) => {
      const isCovered = createFeatureFilter({ features: [glob], root });

      expect(candidates.filter(isCovered).sort()).toEqual(
        listFeatureFiles({ cwd: root, features: [glob] }).sort(),
      );
    },
  );

  test("should judge a file under a symlinked directory by the path it is handed", () => {
    const isCovered = createFeatureFilter({ features: ["**/*.feature"], root });

    expect(isCovered(join(root, "src", "linked", "e.feature"))).toBe(true);
    expect(isCovered(join(tree, "outside", "e.feature"))).toBe(false);
  });

  test("should anchor a relative pattern at the root", () => {
    const isCovered = createFeatureFilter({ features: ["src/*.feature"], root });

    expect(isCovered(join(root, "src", "a.feature"))).toBe(true);
    expect(isCovered(join(tree, "src", "x.feature"))).toBe(false);
  });

  test("should cover a file any one of several patterns matches", () => {
    const isCovered = createFeatureFilter({
      features: ["never/*.feature", "other/*.feature"],
      root,
    });

    expect(isCovered(join(root, "other", "c.feature"))).toBe(true);
    expect(isCovered(join(root, "src", "a.feature"))).toBe(false);
  });
});
