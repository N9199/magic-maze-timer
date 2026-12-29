import { test } from "node:test";
import assert from "node:assert/strict";
import { DURATION, initial, advance, reduce, remaining, restore } from "../site/timer.mjs";
import { displaySeconds, format, formatFlip, nextDisplayDelay } from "../site/timer-display.mjs";

test("starts with three minutes, counts wall-clock elapsed time", () => {
  const started = reduce(initial(), "start", 1000);
  assert.equal(remaining(started, 2000), 179000);
  assert.equal(format(remaining(started, 2000)), "2:59");
});
test("flip swaps remaining and elapsed sand exactly and freezes", () => {
  let s = reduce(initial(), "start", 0);
  s = reduce(s, "flip", 140000);
  assert.equal(s.phase, "flipped");
  assert.equal(s.deadline, null);
  assert.equal(remaining(s, 140000), 140000);
  assert.equal(remaining(s, 200000), 140000);
  s = reduce(s, "resume", 200000);
  assert.equal(s.phase, "running");
  assert.equal(remaining(s, 210000), 130000);
  s = reduce(s, "flip", 210000);
  assert.equal(remaining(s, 210000), 50000);
  assert.equal(s.flips, 2);
});
test("early flip gives less time, without rounding", () => {
  let s = reduce(initial(), "start", 0);
  s = reduce(s, "flip", 12345);
  assert.equal(remaining(s, 12345), 12345);
  assert.equal(format(remaining(s, 12345)), "0:12");
});
test("displayed times add to 3:00 at every millisecond, and preview matches flip", () => {
  for (let left = 0; left <= DURATION; left++) {
    assert.equal(displaySeconds(left) + displaySeconds(DURATION-left), 180);
    assert.equal(formatFlip(left), format(DURATION-left));
    if (left > 0) assert.ok(displaySeconds(left) > 0);
  }
  assert.equal(format(40000), "0:40");
  assert.equal(formatFlip(40000), "2:20");
});
test("pause and resume freeze time", () => {
  let s = reduce(initial(), "start", 0);
  s = reduce(s, "pause", 10000);
  assert.equal(remaining(s, 900000), 170000);
  assert.equal(reduce(s, "flip", 900000), s);
  s = reduce(s, "resume", 900000);
  assert.equal(remaining(s, 910000), 160000);
});
test("an immediate flip runs out; expired timer cannot be revived", () => {
  const s = reduce(reduce(initial(), "start", 0), "flip", 0);
  assert.equal(s.phase, "expired");
  assert.equal(reduce(s, "flip", 1), s);
  assert.deepEqual(reduce(s, "reset", 1), initial());
});
test("expiry wins a race with flip, including after backgrounding", () => {
  const s = reduce(initial(), "start", 0);
  assert.equal(advance(s, DURATION).phase, "expired");
  assert.equal(reduce(s, "flip", DURATION + 1).phase, "expired");
  assert.equal(format(remaining(s, 999999)), "0:00");
});
test("a saved running timer preserves its deadline across reloads", () => {
  const s = restore(JSON.parse(JSON.stringify(reduce(initial(), "start", 1234))));
  assert.equal(remaining(s, 11234), 170000);
  assert.equal(advance(s, 181234).phase, "expired");
  assert.deepEqual(restore({phase:"running", deadline: null}), initial());
});
test("a flipped timer stays frozen through a reload", () => {
  const s = reduce(reduce(initial(), "start", 10), "flip", 12345);
  const restored = restore(JSON.parse(JSON.stringify(s)));
  assert.equal(restored.phase, "flipped");
  assert.equal(remaining(restored, 1e6), 12335);
  assert.equal(reduce(restored, "resume", 1e6).deadline, 1012335);
});

test("display scheduler hits the exact next boundary at all 180,000 milliseconds", () => {
  for (let left = 1; left <= DURATION; left++) {
    const delay = nextDisplayDelay(left), shown = displaySeconds(left);
    assert.ok(delay > 0 && delay <= left);
    assert.equal(displaySeconds(left - delay + 1), shown);
    assert.notEqual(displaySeconds(left - delay), shown);
  }
});
