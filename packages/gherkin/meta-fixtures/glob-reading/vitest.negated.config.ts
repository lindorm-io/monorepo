import { createGlobReadingConfig } from "./create-glob-reading-config.js";
import { INCLUDE, NEGATED_FEATURES } from "./settings.js";

export default createGlobReadingConfig(NEGATED_FEATURES, INCLUDE);
