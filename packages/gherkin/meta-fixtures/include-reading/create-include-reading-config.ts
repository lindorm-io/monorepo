import type { ViteUserConfig } from "vitest/config";
import { createChildConfig } from "../child-config.js";
import { FEATURES, STEPS } from "./settings.js";

export const createIncludeReadingConfig = (include: Array<string>): ViteUserConfig => {
  const config = createChildConfig({ features: FEATURES, steps: STEPS });

  return { ...config, test: { ...config.test, include } };
};
