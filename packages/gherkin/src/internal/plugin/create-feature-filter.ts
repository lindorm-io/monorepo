import { createFilter } from "vite";
import { toAnchored } from "./to-anchored.js";

export type CreateFeatureFilterConfig = {
  features: Array<string>;
  /** Absolute: the root relative patterns, and `**`-led ones, start at. */
  root: string;
};

export const createFeatureFilter = ({
  features,
  root,
}: CreateFeatureFilterConfig): ((file: string) => boolean) =>
  createFilter(features.map(toAnchored), [], { resolve: root });
