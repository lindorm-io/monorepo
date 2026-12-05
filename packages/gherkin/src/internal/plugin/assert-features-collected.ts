import { isString } from "@lindorm/is";
import { configDefaults } from "vitest/config";
import { GherkinError } from "../../errors/GherkinError.js";
import { listFeatureFiles } from "../features/list-feature-files.js";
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

const CADENCE_SUFFIX = /\.(integration|weekly)\.feature$/;

// `!(` opens an extglob, which tinyglobby lists as a positive glob (pinned:
// assert-features-collected.test.ts).
const isPositiveGlob = (glob: string): boolean =>
  glob.startsWith("!") === false || glob.startsWith("!(");

/**
 * A lane include narrows `pattern.feature` to the suffixed form
 * (`toFeatureIncludes` in the repo's vitest.config.base.mjs): the suffixed
 * include proves the cadence-independent FAMILY is wired for collection, so a
 * plain feature the integration/weekly lane correctly leaves out must not read
 * as uncollectable. Each positive suffixed glob is listed as written and
 * beside its family; a `!` glob keeps its suffix, since widening an ignore
 * narrows the listing. Pinned by the integration-mode child in
 * src/e2e/base-config-wiring.test.ts and assert-features-collected.test.ts.
 */
const toCollectedGlobs = (include: Array<string>): Array<string> => [
  ...include,
  ...include
    .filter((glob) => isPositiveGlob(glob) && CADENCE_SUFFIX.test(glob))
    .map((glob) => glob.replace(CADENCE_SUFFIX, ".feature")),
];

/**
 * The companion of assert-features-covered.ts, closing the other half of the
 * gap: `features` proves a `.feature` file is gherkin's to run, but only
 * vitest's `test.include` makes it a collected test — a consumer that
 * OVERWRITES `test.include` after wiring (instead of spreading) keeps the
 * coverage check green while every feature silently drops out of the counts.
 * So every file `features` lists must be among the files vitest lists through
 * `test.include` from its directory, each positive suffixed glob also listed
 * as its cadence FAMILY (toCollectedGlobs) — which means an overwrite that
 * keeps only a lane-suffixed glob still passes: the guard proves the family
 * collectable, never the current mode's own derived includes.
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
  // One listing of the whole set, as vitest lists it: a `!` glob listed alone
  // drops nothing (pinned: assert-features-collected.test.ts).
  const collected = new Set(
    listFeatureFiles({
      cwd: matchDirectory,
      features: toCollectedGlobs(resolvedInclude),
    }),
  );
  const uncollected = files.filter(
    // A file `features` does not list is the coverage guard's orphan.
    (file) => listed.has(file) && collected.has(file) === false,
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
        "A .feature file matches the configured `features` patterns but vitest never collects it — the coverage check passes, the counts stay green, and the feature silently never runs. Either no `test.include` pattern matches it: append the feature globs to `test.include` by spreading the existing array — never overwrite it. Or it lies outside `test.dir` / `--dir`, the directory vitest reads `test.include` from: move it inside, or widen the directory. Or vitest's listing reads a `test.include` glob differently than it looks: `/` is the only path separator, alternatives are a brace set such as `src/{a,b}.feature`, never a top-level `|`, and a `!` glob drops the files it matches, so keep a lane exclusion in `test.exclude`. A feature that must never be collected belongs in the gherkin `exclude` setting.",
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
