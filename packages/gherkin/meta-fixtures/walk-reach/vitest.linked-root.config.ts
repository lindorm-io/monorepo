import { createChildConfig } from "../child-config.js";
import { FEATURES, SETTINGS } from "./settings.js";

// Run with `--root walk-reach-linked-root`, a link to this directory, and no
// `../` include: one moves tinyglobby's crawl above the link, where fdir
// 6.5.0's isRecursive skips `linked/`, `walk-reach-outside` starting with
// `walk-reach`.
const config = createChildConfig({
  ...SETTINGS,
  features: [...FEATURES, ".drafts/draft.feature"],
});

config.test = {
  ...config.test,
  include: ["features/*.feature", ".drafts/draft.feature"],
};

export default config;
