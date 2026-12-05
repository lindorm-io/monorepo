import { createChildConfig } from "../child-config.js";
import { SETTINGS } from "./settings.js";

const config = createChildConfig({ ...SETTINGS, features: ["**/*.feature"] });

config.test = {
  ...config.test,
  include: ["features/*.feature", "../walk-reach-outside/outside.feature"],
};

export default config;
