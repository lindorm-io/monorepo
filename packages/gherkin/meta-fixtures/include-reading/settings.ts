import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE_DIRECTORY = dirname(fileURLToPath(import.meta.url));

export const FEATURES = ["src/**/*.feature"];

export const STEPS = ["steps/**/*.steps.ts"];

export const BACKSLASH_INCLUDE = ["src\\**\\*.feature"];

export const PIPE_INCLUDE = ["src/main.feature|src/x.feature"];

export const NEGATED_INCLUDE = ["src/**/*.feature", "!src/main.feature"];

export const CLASS_INCLUDE = ["src/**/[!x]*.feature"];

export const TRAILING_SLASH_INCLUDE = ["src/**/*.feature/"];

// Template strings, never `join`: it would normalise the segment away.
export const PARENT_SEGMENT_INCLUDE = [`${FIXTURE_DIRECTORY}/x/../src/**/*.feature`];

export const DOUBLE_SLASH_INCLUDE = [`${FIXTURE_DIRECTORY}//src/**/*.feature`];

export const CADENCE_NEGATED_INCLUDE = ["src/**/*.feature", "!src/**/*.weekly.feature"];
