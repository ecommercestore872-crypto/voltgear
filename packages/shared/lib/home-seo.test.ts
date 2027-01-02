import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { HOME_SEO, resolveHomeSeo } from "./home-seo";

describe("home page title and description", () => {
  it("uses the current default when nothing is saved", () => {
    assert.deepEqual(resolveHomeSeo(null), { ...HOME_SEO });
    assert.deepEqual(resolveHomeSeo({ title: " ", description: "" }), { ...HOME_SEO });
  });

  it("ignores the old defaults saved in settings", () => {
    assert.deepEqual(
      resolveHomeSeo({
        title: "Buy n Try — Earbuds, Airbuds, Smartwatches & Chargers in Pakistan",
        description:
          "Shop smartwatches, power banks, GaN chargers and wireless earbuds. Premium electronics accessories with fast shipping.",
      }),
      { ...HOME_SEO },
    );
  });

  it("keeps text the owner wrote", () => {
    assert.deepEqual(resolveHomeSeo({ title: "My title", description: "My text" }), {
      title: "My title",
      description: "My text",
    });
  });

  it("fits on one line in Google", () => {
    assert.ok(HOME_SEO.title.length <= 60);
    assert.ok(HOME_SEO.description.length <= 160);
  });
});
