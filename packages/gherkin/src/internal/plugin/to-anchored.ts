/**
 * vite's createFilter leaves a `**`-leading pattern unanchored, matching
 * outside the directory it resolves the other patterns against; `./` makes it
 * anchor like every other relative pattern (pinned:
 * assert-features-collected.test.ts, create-feature-filter.test.ts).
 */
export const toAnchored = (pattern: string): string =>
  pattern.startsWith("**") ? `./${pattern}` : pattern;
