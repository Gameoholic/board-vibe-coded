/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { minutesOn } from "@board/contracts";
import { finalMs, setPlaying, startVisit, watchedMs } from "../src/visits.ts";

// A visit's clock: only playing counts, nothing double-counts, and a browser that closed mid-video is counted
// up to the last word from its tab, never the hours it was shut.

const MIN = 60_000;

test("only the time a video plays counts", () => {
  let visit = startVisit("v", 1, 0);
  visit = setPlaying(visit, true, 0);
  assert.equal(watchedMs(visit, 5 * MIN), 5 * MIN, "counting while it plays");
  visit = setPlaying(visit, false, 5 * MIN);
  assert.equal(watchedMs(visit, 60 * MIN), 5 * MIN, "paused, nothing more");
  visit = setPlaying(visit, true, 60 * MIN);
  visit = setPlaying(visit, false, 62 * MIN + 30_000);
  assert.equal(minutesOn(finalMs(visit, 70 * MIN, true)), 7, "7½ minutes is 7, as the shop rounds");
});

test("saying the same thing twice changes nothing but when it was heard from", () => {
  let visit = setPlaying(startVisit("v", 1, 0), true, 0);
  visit = setPlaying(visit, true, 3 * MIN);
  assert.equal(watchedMs(visit, 4 * MIN), 4 * MIN, "the stretch still started at 0");
  assert.equal(visit.lastSeen, 3 * MIN);
  visit = setPlaying(visit, false, 4 * MIN);
  visit = setPlaying(visit, false, 9 * MIN);
  assert.equal(watchedMs(visit, 9 * MIN), 4 * MIN);
});

test("a tab lost when Firefox closed counts up to the last time it was heard from", () => {
  let visit = setPlaying(startVisit("v", 1, 0), true, 0);
  visit = setPlaying(visit, true, 10 * MIN);
  assert.equal(finalMs(visit, 8 * 60 * MIN, false), 10 * MIN, "not the night the browser was shut");
  assert.equal(finalMs(visit, 12 * MIN, true), 12 * MIN, "a tab closed now counts up to now");
});
