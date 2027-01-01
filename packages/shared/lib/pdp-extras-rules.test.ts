import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { productCountToShow, toExtras, visiblePanels } from "./pdp-extras-rules";

describe("pdp extras", () => {
  it("is all off when there is no row", () => {
    const e = toExtras(null);
    assert.equal(e.countEnabled, false);
    assert.deepEqual(visiblePanels(e), []);
  });
  it("hides a product count below 10", () => {
    assert.equal(productCountToShow(9), null);
    assert.equal(productCountToShow(10), 10);
  });
  it("shows only enabled panels that have an https photo", () => {
    const e = toExtras({
      panels_enabled: true,
      panels: [
        { enabled: true, image: "https://x/a.jpg", heading: "A" },
        { enabled: true, image: "", heading: "B" },
        { enabled: false, image: "https://x/c.jpg" },
        { enabled: true, image: "javascript:alert(1)" },
      ],
    });
    assert.deepEqual(visiblePanels(e).map((p) => p.heading), ["A"]);
  });
  it("never takes a negative starting number", () => {
    assert.equal(toExtras({ base_count: -5 }).baseCount, 0);
  });
});
