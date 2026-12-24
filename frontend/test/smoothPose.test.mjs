import assert from "node:assert/strict";
import { test } from "node:test";
import { shortestAngle, smoothPose } from "../src/scenes/smoothPose.ts";

test("holds an authoritative pose without mutating it, then blends across render frames", () => {
  const start = { x: 2.5, y: 1.5, angle: 0 };
  const target = Object.freeze({ ...start, x: 2.6175, angle: 0.1125 });
  const first = smoothPose(start, target, 1 / 60);
  const second = smoothPose(first, target, 1 / 60);
  assert.ok(start.x < first.x && first.x < second.x && second.x < target.x);
  assert.ok(0 < first.angle && first.angle < second.angle && second.angle < target.angle);
  assert.ok(Math.abs(second.x - smoothPose(start, target, 1 / 30).x) < 1e-10);
  assert.deepEqual(target, { x: 2.6175, y: 1.5, angle: 0.1125 });
});

test("turns across the angle seam and snaps to the initial pose or a teleport", () => {
  const previous = { x: 2.5, y: 1.5, angle: Math.PI - 0.1 };
  const target = { ...previous, angle: -Math.PI + 0.1 };
  const next = smoothPose(previous, target, 1 / 60);
  assert.ok(shortestAngle(next.angle - previous.angle) > 0);
  assert.ok(shortestAngle(target.angle - next.angle) > 0);
  assert.deepEqual(smoothPose(undefined, target, 1 / 60), target);
  const respawn = { x: 5.5, y: 1.5, angle: 0 };
  assert.deepEqual(smoothPose(previous, respawn, 1 / 60), respawn);
});
