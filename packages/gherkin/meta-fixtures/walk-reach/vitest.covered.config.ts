import { createChildConfig } from "../child-config.js";
import { COVERED_FEATURES, DRAFT_INCLUDES, SETTINGS } from "./settings.js";

const config = createChildConfig({ ...SETTINGS, features: COVERED_FEATURES });

config.test = {
  ...config.test,
  include: ["features/*.feature", ...DRAFT_INCLUDES],
};

export default config;
