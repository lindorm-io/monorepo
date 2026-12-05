import { GherkinError } from "../../errors/GherkinError.js";
import { createFeatureFilter } from "./create-feature-filter.js";
import { toRootUri } from "./to-root-uri.js";

export type AssertFeaturesCoveredOptions = {
  features: Array<string>;
  /**
   * The buildStart walk's `.feature` files minus the excluded ones, absolute
   * (gherkin-plugin.ts).
   */
  files: Array<string>;
  root: string;
};

/**
 * A `.feature` file matching no `features` glob runs zero tests and reports
 * nothing — the silent-pass lie at file granularity — so an uncovered file is
 * a loud config failure at buildStart. Compared against the settings'
 * cadence-INDEPENDENT `features` list, never a mode's resolved includes: a
 * unit lane deliberately excluding `*.integration.feature` must not trip this.
 * `files` comes from the ONE buildStart walk shared with
 * assert-features-collected.ts, so the two guards judge the same file set.
 */
export const assertFeaturesCovered = ({
  features,
  files,
  root,
}: AssertFeaturesCoveredOptions): void => {
  const isCovered = createFeatureFilter({ features, root });
  const orphans = files
    .filter((file) => isCovered(file) === false)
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
        "A .feature file exists under the project root but matches none of the configured `features` patterns, so it would silently run zero tests. Widen the patterns, or move/delete the file.",
      data: { features, orphans, root },
    },
  );
};
