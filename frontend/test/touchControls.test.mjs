import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptsMouseCombat, stickVector, aimDelta, fireSteer } from "../src/touchControls.ts";

test("touch sticks ignore drift and limit diagonal movement to full speed", () => {
  assert.deepEqual(stickVector(0.05, -0.05), { x: 0, y: 0 });
  assert.deepEqual(stickVector(1, 0), { x: 1, y: 0 });
  assert.equal(Math.hypot(...Object.values(stickVector(2, -2))), 1);
  const partial = stickVector(-0.5, 0);
  assert.ok(partial.x < 0 && partial.x > -0.5);
});

test("touch layout ignores mouse combat so overlay taps do not fire or look", () => {
  assert.equal(acceptsMouseCombat(true, "mouse"), false);
  assert.equal(acceptsMouseCombat(false, "mouse"), true);
  assert.equal(acceptsMouseCombat(false, "touch"), false);
});

test("touch aim tracks swipe distance, inversion, zoom and sensitivity", () => {
  const full = aimDelta(60, -25, 100, false, false);
  assert.ok(full.pitch > 0 && full.yaw > 0);
  const half = aimDelta(30, -12.5, 100, false, false);
  assert.equal(full.yaw, half.yaw * 2);
  assert.deepEqual(aimDelta(60, -25, 100, true, false), half);
  assert.deepEqual(aimDelta(60, -25, 50, false, false), half);
  assert.equal(aimDelta(60, -25, 100, false, true).pitch, -full.pitch);
});

test("dragging Fire only keeps turning after a deliberate horizontal pull", () => {
  assert.equal(fireSteer(35), 0);
  assert.equal(fireSteer(54), 0.5);
  assert.equal(fireSteer(-54), -0.5);
  assert.equal(fireSteer(200), 1);
});
