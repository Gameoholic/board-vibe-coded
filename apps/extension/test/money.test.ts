/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { affordableMinutes, costOf, perMinute } from "../src/money.ts";

// The extension prices minutes exactly as the board's shop does: an hour's cost over the minutes, rounded once,
// half-up — and never lets more minutes through than the points pay for.

test("minutes cost what the board's shop charges for them", () => {
  assert.equal(costOf(3000, 18), 900, "3% an hour, 18 minutes");
  assert.equal(costOf(2500, 17), 708, "2500 × 17 ÷ 60 = 708.33, rounded once");
  assert.equal(perMinute(3000), 50);
});

test("the minutes a balance pays for are the most that cost no more than it", () => {
  assert.equal(affordableMinutes(4200, 3000), 84);
  assert.equal(affordableMinutes(20, 3000), 0, "0.02% isn't a minute at 0.05%");
  assert.equal(affordableMinutes(-500, 3000), 0, "below zero buys nothing");
  for (const [balance, hourly] of [[708, 2500], [709, 2500], [707, 2500], [1, 59], [100_000, 7]]) {
    const minutes = affordableMinutes(balance, hourly);
    assert.ok(costOf(hourly, minutes) <= balance, `${minutes} minutes fit ${balance}`);
    assert.ok(costOf(hourly, minutes + 1) > balance, `one more wouldn't fit ${balance}`);
  }
});
