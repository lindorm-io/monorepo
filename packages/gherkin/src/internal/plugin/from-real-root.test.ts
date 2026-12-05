import { describe, expect, test } from "vitest";
import { fromRealRoot } from "./from-real-root.js";

describe("fromRealRoot", () => {
  test("should name a file under the root's real path under the root", () => {
    expect(
      fromRealRoot({
        file: "/real/pkg/src/a.feature",
        realRoot: "/real/pkg",
        root: "/linked/pkg",
      }),
    ).toBe("/linked/pkg/src/a.feature");
  });

  test("should leave a file outside the root's real path as it is", () => {
    expect(
      fromRealRoot({
        file: "/real/shared/a.feature",
        realRoot: "/real/pkg",
        root: "/linked/pkg",
      }),
    ).toBe("/real/shared/a.feature");
  });

  test("should leave a file whose directory only starts with the root's real path as it is", () => {
    expect(
      fromRealRoot({
        file: "/real/pkg-outside/a.feature",
        realRoot: "/real/pkg",
        root: "/linked/pkg",
      }),
    ).toBe("/real/pkg-outside/a.feature");
  });

  test("should leave every file as it is under a root that is its own real path", () => {
    expect(
      fromRealRoot({
        file: "/repo/pkg/src/a.feature",
        realRoot: "/repo/pkg",
        root: "/repo/pkg",
      }),
    ).toBe("/repo/pkg/src/a.feature");
  });
});
