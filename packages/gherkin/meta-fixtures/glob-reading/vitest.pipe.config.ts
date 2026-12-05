import { createGlobReadingConfig } from "./create-glob-reading-config.js";
import { INCLUDE, PIPE_FEATURES } from "./settings.js";

export default createGlobReadingConfig(PIPE_FEATURES, INCLUDE);
