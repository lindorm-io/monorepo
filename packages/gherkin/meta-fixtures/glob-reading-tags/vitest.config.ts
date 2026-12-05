import { createChildConfig } from "../child-config.js";

const config = createChildConfig({ features: ["src\\**\\*.feature", "src/b.feature"] });

config.test = { ...config.test, include: ["src/**/*.feature"] };

export default config;
