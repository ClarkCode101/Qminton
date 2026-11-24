import { describe, expect, it } from "vitest";

import favicon from "../../public/favicon.svg?raw";
import * as paths from "@/components/qminton-logo-paths";

describe("Qminton logo", () => {
  it("favicon.svg has the same drawing as the logo in the app", () => {
    const shapes = [
      paths.MARK_TRANSFORM,
      paths.MARK_RING,
      paths.MARK_WHITE,
      paths.MARK_CORK_SHADE,
      paths.MARK_BAND,
      ...paths.MARK_SPEED_LINES.map(([line]) => line),
    ];
    for (const shape of shapes) expect(favicon).toContain(shape);
  });
});
