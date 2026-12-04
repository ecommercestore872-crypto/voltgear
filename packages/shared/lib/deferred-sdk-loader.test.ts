import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";

import { deferredSdkLoaderScript } from "./deferred-sdk-loader";
import { gaHeadScript } from "./ga-head-script";

function fakeWindow(readyState: string) {
  const listeners = new Map<string, Array<() => void>>();
  const calls: string[] = [];
  const idle: Array<() => void> = [];
  const win: any = {
    __META_SDK_LOAD__: () => calls.push("meta"),
    __GA_LOAD__: () => calls.push("ga"),
    addEventListener: (t: string, f: () => void) => listeners.set(t, [...(listeners.get(t) ?? []), f]),
    removeEventListener: (t: string, f: () => void) => listeners.set(t, (listeners.get(t) ?? []).filter((x) => x !== f)),
    requestIdleCallback: (f: () => void) => { idle.push(f); return 1; },
    setTimeout: (f: () => void) => { idle.push(f); return 1; },
  };
  win.window = win;
  win.document = { readyState };
  vm.runInNewContext(deferredSdkLoaderScript(), win);
  return {
    calls,
    fire: (t: string) => (listeners.get(t) ?? []).slice().forEach((f) => f()),
    runIdle: () => idle.splice(0).forEach((f) => f()),
    count: () => [...listeners.values()].reduce((n, l) => n + l.length, 0),
  };
}

test("pixel libraries wait for load then idle, and start exactly once", () => {
  const p = fakeWindow("loading");
  assert.deepEqual(p.calls, []);
  p.fire("load");
  assert.deepEqual(p.calls, []);
  p.runIdle();
  assert.deepEqual(p.calls, ["meta", "ga"]);
  p.fire("pointerdown");
  assert.deepEqual(p.calls, ["meta", "ga"]);
  assert.equal(p.count(), 1, "only the one-shot load listener may remain");
});

test("first touch, scroll, key press or leaving starts them at once", () => {
  for (const type of ["pointerdown", "touchstart", "scroll", "keydown", "pagehide"]) {
    const p = fakeWindow("loading");
    p.fire(type);
    assert.deepEqual(p.calls, ["meta", "ga"], type);
  }
});

test("already-loaded page still waits for idle", () => {
  const p = fakeWindow("complete");
  assert.deepEqual(p.calls, []);
  p.runIdle();
  assert.deepEqual(p.calls, ["meta", "ga"]);
});

test("GA head script defers gtag.js but keeps config queued", () => {
  const appended: any[] = [];
  const win: any = {
    navigator: {},
    document: { head: { appendChild: (el: any) => appended.push(el) }, createElement: () => ({}) },
  };
  win.window = win;
  vm.runInNewContext(gaHeadScript("G-TEST"), win);
  assert.equal(win.dataLayer.length, 2, "js and config calls stay queued");
  assert.equal(appended.length, 0);
  assert.equal(typeof win.__GA_LOAD__, "function");
  win.__GA_LOAD__();
  assert.equal(appended[0].src, "https://www.googletagmanager.com/gtag/js?id=G-TEST");
});
