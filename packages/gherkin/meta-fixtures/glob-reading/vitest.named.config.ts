import { createGlobReadingConfig } from "./create-glob-reading-config.js";
import { NAMED_FEATURES } from "./settings.js";

export default createGlobReadingConfig(NAMED_FEATURES, ["src/**/*.test.ts"]);
