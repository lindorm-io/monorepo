import { createChildConfig } from "../child-config.js";
import { SETTINGS } from "./settings.js";

export default createChildConfig({
  ...SETTINGS,
  features: ["**/../features/**/*.feature"],
});
