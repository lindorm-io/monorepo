import type { ViteUserConfig } from "vitest/config";
import { createChildConfig } from "../child-config.js";
import { STEPS } from "./settings.js";

export const createGlobReadingConfig = (
  features: Array<string>,
  include: Array<string>,
): ViteUserConfig => {
  const config = createChildConfig({ features, steps: STEPS });

  return { ...config, test: { ...config.test, include } };
};
