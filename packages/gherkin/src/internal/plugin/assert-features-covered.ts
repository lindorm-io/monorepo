import { GherkinError } from "../../errors/GherkinError.js";
import { toRootUri } from "./to-root-uri.js";

export type AssertFeaturesCoveredOptions = {
  features: Array<string>;
  /**
   * The buildStart walk's `.feature` files minus the excluded ones, absolute
   * (gherkin-plugin.ts).
   */
  files: Array<string>;
  /** listFeatureFiles for `features` from the root (gherkin-plugin.ts). */
  listed: ReadonlySet<string>;
  root: string;
};

/**
 * A `.feature` file `features` does not list runs zero tests and reports
 * nothing — the silent-pass lie at file granularity — so an unlisted file is
 * a loud config failure at buildStart. Compared against the settings'
 * cadence-INDEPENDENT `features` list, never a mode's resolved includes: a
 * unit lane deliberately excluding `*.integration.feature` must not trip this.
 * `files` and `listed` come from the ONE buildStart walk and listing shared
 * with assert-features-collected.ts, so the two guards judge the same file set
 * by the same membership.
 */
export const assertFeaturesCovered = ({
  features,
  files,
  listed,
  root,
}: AssertFeaturesCoveredOptions): void => {
  const orphans = files
    .filter((file) => listed.has(file) === false)
    .map((file) => toRootUri(root, file));

  if (orphans.length === 0) {
    return;
  }

  throw new GherkinError(
    [
      "Feature file(s) not covered by the configured `features` patterns — they would never run:",
      ...orphans.map((uri) => `  ${uri}`),
      "Configured patterns:",
      ...features.map((pattern) => `  ${pattern}`),
    ].join("\n"),
    {
      code: "feature_not_included",
      details:
        "A .feature file exists under the project root but is not among the files the configured `features` patterns list, so it would silently run zero tests. `features` is read as vitest reads `test.include`: `/` is the only path separator, alternatives are a brace set such as `src/{a,b}.feature`, never a top-level `|`, and a `!` pattern drops the files it matches. Fix or widen the patterns, name the file in `exclude` to keep it out of the suite, or move or delete the file.",
      data: { features, orphans, root },
    },
  );
};
