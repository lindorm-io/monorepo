import { createChildConfig } from "../child-config.js";
import { FEATURES, SETTINGS } from "./settings.js";

export default createChildConfig({
  ...SETTINGS,
  features: [...FEATURES, "../walk-reach-outside/invalid.feature"],
});
