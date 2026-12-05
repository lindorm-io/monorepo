import type { GherkinSettings } from "../../src/types/gherkin-settings.js";

export const FEATURES = ["features/**/*.feature"];

export const STEPS = ["steps/**/*.steps.ts"];

/**
 * One draft per place the startup walk never looks: a dot-named directory,
 * `dist`, `coverage` (both planted by src/e2e/meta-walk-reach.test.ts, being
 * gitignored), a symbolically linked directory (the link planted there too)
 * and outside the root.
 */
export const DRAFT_INCLUDES = [
  ".drafts/draft.feature",
  "dist/draft.feature",
  "coverage/draft.feature",
  "linked/draft.feature",
  "../walk-reach-outside/outside.feature",
];

/**
 * The draft under the link by its target's real path: the path vitest hands
 * the transform hook (pinned: src/e2e/meta-walk-reach.test.ts).
 */
export const COVERED_FEATURES = [
  ...FEATURES,
  ".drafts/draft.feature",
  "dist/draft.feature",
  "coverage/draft.feature",
  "../walk-reach-outside/linked/draft.feature",
  "../walk-reach-outside/outside.feature",
];

export const SETTINGS = {
  features: FEATURES,
  steps: STEPS,
} satisfies GherkinSettings;
