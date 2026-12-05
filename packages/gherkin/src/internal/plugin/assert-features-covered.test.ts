import { describe, expect, test } from "vitest";
import { capture } from "../../__fixtures__/test-helpers.js";
import { assertFeaturesCovered } from "./assert-features-covered.js";

const ROOT = "/repo/pkg";

describe("assertFeaturesCovered", () => {
  test("should stay silent when the listing holds every feature file", () => {
    const files = [
      `${ROOT}/src/features/a.feature`,
      `${ROOT}/src/features/b.integration.feature`,
    ];

    expect(() =>
      assertFeaturesCovered({
        features: ["src/**/*.feature"],
        files,
        listed: new Set(files),
        root: ROOT,
      }),
    ).not.toThrow();
  });

  test("should throw feature_not_included for an uncovered feature file", () => {
    const error = capture(() =>
      assertFeaturesCovered({
        features: ["src/**/*.feature"],
        files: [`${ROOT}/src/features/a.feature`, `${ROOT}/stray/orphan.feature`],
        listed: new Set([`${ROOT}/src/features/a.feature`]),
        root: ROOT,
      }),
    );

    // The message lists only ROOT-RELATIVE paths, so it is deterministic
    // across machines and snapshot-safe; `data.root` is not.
    expect(error.message).toMatchSnapshot();
    expect(error.code).toBe("feature_not_included");
    expect(error.data.orphans).toEqual(["stray/orphan.feature"]);
    expect(error.data.features).toEqual(["src/**/*.feature"]);
    expect(error.data.root).toBe(ROOT);
  });

  test("should judge membership by the listing it is handed alone", () => {
    const error = capture(() =>
      assertFeaturesCovered({
        features: ["src/**/*.feature"],
        files: [`${ROOT}/src/a.feature`],
        listed: new Set(),
        root: ROOT,
      }),
    );

    expect(error.code).toBe("feature_not_included");
    expect(error.data.orphans).toEqual(["src/a.feature"]);
  });

  test("should name every uncovered file, sorted", () => {
    // `files` arrives sorted from the buildStart walk (walk-feature-files.ts);
    // the orphans list preserves that order.
    const error = capture(() =>
      assertFeaturesCovered({
        features: ["src/**/*.feature"],
        files: [`${ROOT}/second.feature`, `${ROOT}/stray/orphan.feature`],
        listed: new Set(),
        root: ROOT,
      }),
    );

    expect(error.data.orphans).toEqual(["second.feature", "stray/orphan.feature"]);
  });
});
