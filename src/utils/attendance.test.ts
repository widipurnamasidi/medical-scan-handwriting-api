import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceInMeters } from "./attendance";

test("distanceInMeters returns zero for matching coordinates", () => {
  assert.equal(distanceInMeters(-6.2, 106.8, -6.2, 106.8), 0);
});

test("distanceInMeters calculates a known short distance", () => {
  const distance = distanceInMeters(0, 0, 0, 0.001);
  assert.ok(distance > 111 && distance < 112);
});
