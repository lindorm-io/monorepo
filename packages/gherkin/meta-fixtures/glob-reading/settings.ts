export const STEPS = ["steps/**/*.steps.ts"];

export const INCLUDE = ["src/**/*.feature"];

export const BACKSLASH_FEATURES = ["src\\**\\*.feature"];

export const PIPE_FEATURES = ["src/main.feature|src/other.feature"];

export const EMPTY_FEATURES: Array<string> = [];

export const NEGATED_FEATURES = ["src/**/*.feature", "!src/a.feature"];

export const CLASS_FEATURES = ["src/**/[!x]*.feature"];

export const BRACE_FEATURES = ["src/{a,main}.feature"];

export const NAMED_FEATURES = ["src\\**\\*.feature", "src/**/*.feature"];
