import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptsMouseCombat, stickVector } from "../src/touchControls.ts";

test("touch sticks ignore drift and limit diagonal movement to full speed", () => {
  assert.deepEqual(stickVector(0.05, -0.05), { x: 0, y: 0 });
  assert.deepEqual(stickVector(1, 0), { x: 1, y: 0 });
  assert.equal(Math.hypot(...Object.values(stickVector(2, -2))), 1);
  const partial = stickVector(-0.5, 0);
  assert.ok(partial.x < 0 && partial.x > -0.5);
});

test("touch layout ignores mouse combat so overlay taps do not fire or look", () => {
  const canvas = { id: "application" };
  const fireButton = { id: "fire" };
  assert.equal(acceptsMouseCombat(true, canvas, canvas), false);
  assert.equal(acceptsMouseCombat(false, canvas, canvas), true);
  assert.equal(acceptsMouseCombat(false, fireButton, canvas), false);
});
