import { isString } from "@lindorm/is";
import { createFilter } from "vite";
import { configDefaults } from "vitest/config";
import { GherkinError } from "../../errors/GherkinError.js";
import { listFeatureFiles } from "../features/list-feature-files.js";
import { toAnchored } from "./to-anchored.js";
import { toRootUri } from "./to-root-uri.js";

export type AssertFeaturesCollectedOptions = {
  features: Array<string>;
  files: Array<string>;
  /** vitest's resolved `test.include`; absent when the consumer set none. */
  include?: Array<string>;
  /** listFeatureFiles for `features` from the root (gherkin-plugin.ts). */
  listed: ReadonlySet<string>;
  /** Absolute: vitest's `dir || root`, the directory it globs `include` under. */
  matchDirectory: string;
  root: string;
};

type UncollectedFeature = {
  /**
   * The first `features` pattern whose own listing holds the file; absent
   * when only the patterns together list it.
   */
  pattern?: string;
  /** Root-relative path, matching the coverage guard's message format. */
  uri: string;
};

/**
 * A lane include narrows `pattern.feature` to the suffixed form
 * (`toFeatureIncludes` in the repo's vitest.config.base.mjs): the suffixed
 * include proves the
 * cadence-independent FAMILY is wired for collection, so a plain feature the
 * integration/weekly lane correctly leaves out must not read as
 * uncollectable. Pinned by the integration-mode child in
 * src/e2e/base-config-wiring.test.ts.
 */
const toCadenceIndependent = (pattern: string): string =>
  pattern.replace(/\.(integration|weekly)\.feature$/, ".feature");

/**
 * The companion of assert-features-covered.ts, closing the other half of the
 * gap: `features` proves a `.feature` file is gherkin's to run, but only
 * vitest's `test.include` makes it a collected test — a consumer that
 * OVERWRITES `test.include` after wiring (instead of spreading) keeps the
 * coverage check green while every feature silently drops out of the counts.
 * So every file `features` lists must match an include pattern
 * in its cadence FAMILY (toCadenceIndependent) — which means an overwrite
 * that keeps only a lane-suffixed glob still passes: the guard proves the
 * family collectable, never the current mode's own derived includes.
 * `test.exclude` is never consulted: a lane exclusion prunes files the
 * include still names, and a feature that must never be collected is named
 * by the `exclude` setting, whose files never reach this guard
 * (gherkin-plugin.ts) — a visible decision, not this failure.
 */
export const assertFeaturesCollected = ({
  features,
  files,
  include,
  listed,
  matchDirectory,
  root,
}: AssertFeaturesCollectedOptions): void => {
  // Absent include means vitest applies its own default test globs — those
  // can never match `*.feature`, and substituting the real defaults keeps
  // the error naming the list vitest actually uses.
  const resolvedInclude = include ?? [...configDefaults.include];
  // An EXPLICITLY empty include collects nothing in vitest, but createFilter
  // reads an empty include list as "match everything" — handed through, the
  // guard would fail OPEN on the one config that collects the least. So
  // empty ⇒ no file is collectable.
  const collected =
    resolvedInclude.length === 0
      ? () => false
      : createFilter(resolvedInclude.map(toCadenceIndependent).map(toAnchored), [], {
          resolve: matchDirectory,
        });
  const uncollected = files.filter(
    // A file `features` does not list is the coverage guard's orphan.
    (file) => listed.has(file) && collected(file) === false,
  );

  if (uncollected.length === 0) {
    return;
  }

  // A pattern listed alone loses the `!` patterns beside it and the crawl
  // root its siblings widen, so it only names a file, on this failure path
  // (pinned: assert-features-collected.test.ts).
  const listings = features.map((pattern) => ({
    listing: new Set(listFeatureFiles({ cwd: root, features: [pattern] })),
    pattern,
  }));
  const entries = uncollected.map((file): UncollectedFeature => {
    const pattern = listings.find(({ listing }) => listing.has(file))?.pattern;
    const uri = toRootUri(root, file);

    return isString(pattern) ? { pattern, uri } : { uri };
  });

  const matchDirectoryUri = toRootUri(root, matchDirectory);

  // Every uncollected file, matching the coverage guard's list-all shape:
  // one failure names the whole fix.
  throw new GherkinError(
    [
      "Feature file(s) matched by `features` but never collected by vitest's `test.include` — the run would stay green without them:",
      ...entries.map(
        ({ pattern, uri }) =>
          `  ${uri} (matches: ${pattern ?? "`features` only as a whole"})`,
      ),
      `Resolved test.include, relative to \`${matchDirectoryUri}\`:`,
      ...resolvedInclude.map((pattern) => `  ${pattern}`),
    ].join("\n"),
    {
      code: "feature_not_collected",
      details:
        "A .feature file matches the configured `features` patterns but vitest never collects it — the coverage check passes, the counts stay green, and the feature silently never runs. Either no `test.include` pattern matches it: append the feature globs to `test.include` by spreading the existing array — never overwrite it. Or it lies outside `test.dir` / `--dir`, the directory vitest reads `test.include` from: move it inside, or widen the directory. A feature that must never be collected belongs in the gherkin `exclude` setting.",
      data: {
        features,
        include: resolvedInclude,
        matchDirectory: matchDirectoryUri,
        root,
        uncollected: entries,
      },
    },
  );
};
