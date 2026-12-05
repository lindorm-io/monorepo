import { readFile } from "node:fs/promises";
import { assertTagNames } from "../model/assert-tag-names.js";
import { toVitestTags } from "../model/to-vitest-tags.js";
import { collectFeatureTags } from "./collect-feature-tags.js";
import { toRootUri } from "./to-root-uri.js";

/** The minimal vitest TestTagDefinition shape the scan produces. */
export type GherkinTagDeclaration = { name: string };

export type ScanTagDeclarationsOptions = {
  /**
   * Tag names the user config already declares — skipped, because vitest
   * rejects a duplicate `test.tags` name at startup (vitest 5.0.3
   * `dist/chunks/index.DpLw24bj.js`: "Tag names must be unique"). Merging is
   * vite's job; NOT re-declaring is this scan's.
   */
  declared: Array<string>;
  /** listFeatureFiles for `features` from the root, excluded files removed (gherkin-plugin.ts). */
  listed: Array<string>;
  root: string;
};

/**
 * The union of every tag in every configured `.feature` file, as vitest tag
 * declarations for `test.tags`. Mandatory, not an optimization: vitest's
 * strictTags (default true, kept) fails collection on any UNDECLARED tag a
 * registered test carries — a file carrying one missed tag fails collection
 * and none of its scenarios run (pinned: meta-tags.test.ts). Reads every
 * file the listing of the cadence-INDEPENDENT `features` returns, wherever it
 * sits, so a lane-excluded file's tags are still declared; a file the
 * `exclude` setting removed is never read.
 */
export const scanTagDeclarations = async ({
  declared,
  listed,
  root,
}: ScanTagDeclarationsOptions): Promise<Array<GherkinTagDeclaration>> => {
  const names = new Set<string>();

  // Code-unit order: the first illegal tag name read is the one reported.
  for (const file of [...listed].sort()) {
    const tags = collectFeatureTags(await readFile(file, "utf8"));

    // Anchored HERE or nowhere: an illegal vitest tag name kills the run at
    // config resolution, before any transform, and vitest's own message
    // names no file (assert-tag-names.ts).
    assertTagNames(tags, toRootUri(root, file));

    for (const tag of tags) {
      names.add(tag.name);
    }
  }

  const skip = new Set(declared);

  return toVitestTags([...names])
    .filter((name) => skip.has(name) === false)
    .map((name) => ({ name }));
};
