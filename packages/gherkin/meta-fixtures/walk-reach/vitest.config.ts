import { createChildConfig } from "../child-config.js";
import { DRAFT_INCLUDES, SETTINGS } from "./settings.js";

const config = createChildConfig(SETTINGS);

config.test = {
  ...config.test,
  include: ["features/*.feature", ...DRAFT_INCLUDES],
};

export default config;
