import { resolve } from "node:path";
import { globSync } from "tinyglobby";

export type ListFeatureFilesOptions = {
  cwd: string;
  features: Array<string>;
};

// vitest's `globProjectFiles` options less its `ignore`: the collection check lists
// `test.include` through it, and the rule reports a step reached only from a file it leaves
// out. pinned: no-unreached-step.test.ts, assert-features-collected.test.ts
export const listFeatureFiles = ({
  cwd,
  features,
}: ListFeatureFilesOptions): Array<string> =>
  globSync(features, {
    cwd,
    dot: true,
    expandDirectories: false,
    followSymbolicLinks: true,
  }).map((path) => resolve(cwd, path));
