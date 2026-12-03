import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, it } from "node:test";
import vm from "node:vm";

import { buildMetaServerEventPayload } from "./meta-events-api";
import { metaVisitorCountry } from "./meta-ip";
import { metaHash } from "./meta-matching";
import { META_FBP_WAIT_TRIES, metaPixelHeadScript } from "./meta-pixel-head-script";
import { mirrorToServer } from "./meta-pixel-events";

const FBP = "fb.1.1700000000000.1234567890";
const BASE = { eventName: "PageView" as const, eventId: "evt-1234567890", pageUrl: "https://buyntryy.com/", externalId: "abc123" };

describe("visitor country on browser-mirrored server events", () => {
  it("reads a present country code and sends it normalized and hashed", () => {
    const country = metaVisitorCountry(new Headers({ "x-vercel-ip-country": " PK " }));
    assert.equal(country, "pk");
    const user = buildMetaServerEventPayload({ ...BASE, country })!.data[0].user_data;
    assert.deepEqual(user.country, [metaHash("pk")]);
    assert.equal(metaVisitorCountry(new Headers({ "x-vercel-ip-country": "AE" })), "ae");
  });

  it("sends nothing when the header is missing", () => {
    assert.equal(metaVisitorCountry(new Headers()), undefined);
    const user = buildMetaServerEventPayload({ ...BASE, country: undefined })!.data[0].user_data;
    assert.equal("country" in user, false);
  });

  it("sends nothing for invalid values", () => {
    for (const value of ["", "XX", "T1", "PAK", "P", "1A", "p-", "Pakistan"]) {
      assert.equal(metaVisitorCountry(new Headers({ "x-vercel-ip-country": value })), undefined, value);
    }
    const user = buildMetaServerEventPayload({ ...BASE, country: "PAK" })!.data[0].user_data;
    assert.equal("country" in user, false);
  });

  it("the events route passes the request country through", () => {
    const route = readFileSync(resolve(process.cwd(), "apps/storefront/app/api/meta/events/route.ts"), "utf8");
    assert.match(route, /country: metaVisitorCountry\(request\.headers\)/);
    assert.doesNotMatch(route, /country: ["']pk["']/i);
  });
});

/** Fake page: manual timers, cookie jar, window/document listeners. */
function fakePage(opts: { fbp?: boolean; search?: string; cookies?: string[] } = {}) {
  const timers: Array<() => void> = [];
  const listeners = new Map<string, Set<() => void>>();
  const jar: string[] = [...(opts.fbp ? [`_fbp=${FBP}`] : []), ...(opts.cookies ?? [])];
  const posts: Array<{ url: string; body: any }> = [];
  const on = (type: string, fn: () => void) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type)!.add(fn); };
  const off = (type: string, fn: () => void) => listeners.get(type)?.delete(fn);
  const doc: any = {
    visibilityState: "visible",
    get cookie() { return jar.join("; "); }, set cookie(v: string) { const kv = v.split(";")[0]; const i = jar.findIndex((c) => c.split("=")[0] === kv.split("=")[0]); if (i >= 0) jar[i] = kv; else jar.push(kv); },
    head: { appendChild: () => {} }, createElement: () => ({}),
    addEventListener: on, removeEventListener: off,
  };
  const win: any = {
    localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null },
    navigator: {},
    location: { pathname: "/product/x", search: opts.search ?? "", hash: "", hostname: "buyntryy.com", origin: "https://buyntryy.com" },
    crypto: { randomUUID: () => "11111111-2222-3333-4444-555555555555" },
    setTimeout: (f: () => void) => { timers.push(f); return timers.length; },
    fetch: (url: string, init: any) => { posts.push({ url, body: JSON.parse(init.body) }); return Promise.resolve(); },
    addEventListener: on, removeEventListener: off,
    Date, Math, JSON,
  };
  win.window = win;
  win.document = doc;
  return {
    win, doc, posts, jar,
    tick() { const f = timers.shift(); if (f) f(); return Boolean(f); },
    runAll() { let n = 0; while (this.tick()) if (++n > 1000) throw new Error("timer loop"); },
    fire(type: string) { for (const fn of [...(listeners.get(type) ?? [])]) fn(); },
    hide() { doc.visibilityState = "hidden"; this.fire("visibilitychange"); },
    listenerCount() { return [...listeners.values()].reduce((n, s) => n + s.size, 0); },
  };
}

function runHeadScript(page: ReturnType<typeof fakePage>) {
  vm.runInNewContext(metaPixelHeadScript({ pixelId: "1707417188053568", testMode: false }), page.win);
}

describe("head script first PageView server copy", () => {
  it("sends once when the cookie arrives during the wait", () => {
    const page = fakePage();
    runHeadScript(page);
    assert.equal(page.posts.length, 0);
    page.tick(); page.tick();
    page.jar.push(`_fbp=${FBP}`);
    page.runAll();
    page.fire("pagehide"); page.hide();
    assert.equal(page.posts.length, 1);
    assert.equal(page.posts[0].body.eventName, "PageView");
    assert.equal(page.listenerCount(), 0);
  });

  it("sends once when the wait times out", () => {
    const page = fakePage();
    runHeadScript(page);
    let ticks = 0;
    while (page.tick()) ticks++;
    assert.equal(ticks, META_FBP_WAIT_TRIES);
    page.fire("pagehide");
    assert.equal(page.posts.length, 1);
  });

  it("sends at once when the visitor leaves early, never again after", () => {
    for (const leave of ["pagehide", "hidden"] as const) {
      const page = fakePage();
      runHeadScript(page);
      page.tick();
      if (leave === "pagehide") page.fire("pagehide"); else page.hide();
      assert.equal(page.posts.length, 1, leave);
      page.jar.push(`_fbp=${FBP}`);
      page.runAll();
      page.fire("pagehide"); page.hide();
      assert.equal(page.posts.length, 1, leave);
    }
  });

  it("ignores a visibility change that is not a hide", () => {
    const page = fakePage();
    runHeadScript(page);
    page.fire("visibilitychange");
    assert.equal(page.posts.length, 0);
    page.runAll();
    assert.equal(page.posts.length, 1);
  });
});

describe("mirrorToServer", () => {
  const saved = { window: Object.getOwnPropertyDescriptor(globalThis, "window"), document: Object.getOwnPropertyDescriptor(globalThis, "document") };
  afterEach(() => {
    for (const key of ["window", "document"] as const) {
      const d = saved[key];
      if (d) Object.defineProperty(globalThis, key, d); else Reflect.deleteProperty(globalThis, key);
    }
  });
  function install() {
    const page = fakePage();
    Object.defineProperty(globalThis, "window", { value: page.win, configurable: true, writable: true });
    Object.defineProperty(globalThis, "document", { value: page.doc, configurable: true, writable: true });
    return page;
  }
  const copy = { eventName: "ViewContent", eventId: "evt-abcdef123456" };

  it("sends once when the cookie arrives", () => {
    const page = install();
    mirrorToServer(copy);
    page.tick();
    page.jar.push(`_fbp=${FBP}`);
    page.runAll(); page.fire("pagehide");
    assert.equal(page.posts.length, 1);
    assert.equal(page.posts[0].body.eventId, copy.eventId);
  });

  it("sends once on timeout", () => {
    const page = install();
    mirrorToServer(copy);
    page.runAll(); page.fire("pagehide"); page.hide();
    assert.equal(page.posts.length, 1);
  });

  it("sends at once when the page is left early, never twice", () => {
    const page = install();
    mirrorToServer(copy);
    page.tick();
    page.fire("pagehide");
    assert.equal(page.posts.length, 1);
    page.runAll(); page.hide();
    assert.equal(page.posts.length, 1);
    assert.equal(page.listenerCount(), 0);
  });
});

describe("ad click cookie (_fbc)", () => {
  const fbcOf = (page: ReturnType<typeof fakePage>) => page.jar.find((c) => c.startsWith("_fbc="))?.slice(5);

  it("replaces an older click when a new fbclid arrives", () => {
    const page = fakePage({ search: "?fbclid=NEWCLICK", cookies: ["_fbc=fb.1.1600000000000.OLDCLICK"] });
    runHeadScript(page);
    assert.match(fbcOf(page)!, /^fb\.1\.\d+\.NEWCLICK$/);
  });

  it("keeps the original time when the same click id returns", () => {
    const page = fakePage({ search: "?fbclid=SAMECLICK", cookies: ["_fbc=fb.1.1600000000000.SAMECLICK"] });
    runHeadScript(page);
    assert.equal(fbcOf(page), "fb.1.1600000000000.SAMECLICK");
  });

  it("sets it on a first visit from an ad and leaves it alone without fbclid", () => {
    const first = fakePage({ search: "?fbclid=FIRST" });
    runHeadScript(first);
    assert.match(fbcOf(first)!, /\.FIRST$/);
    const plain = fakePage({ cookies: ["_fbc=fb.1.1600000000000.KEEP"] });
    runHeadScript(plain);
    assert.equal(fbcOf(plain), "fb.1.1600000000000.KEEP");
  });
});

describe("server event rate limit", () => {
  it("limits per browser id with a looser per-IP cap", () => {
    const route = readFileSync(resolve(process.cwd(), "apps/storefront/app/api/meta/events/route.ts"), "utf8");
    assert.match(route, /browserLimiter\.take\(externalId \? \{ sid: externalId \} : \{ ip \}\)/);
    assert.match(route, /ipLimiter = createMemoryRateLimiter\(\{ limit: 600/);
  });
});
