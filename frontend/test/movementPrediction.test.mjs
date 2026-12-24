import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_MAP } from "../../shared/cityMap.ts";
import { applyMovement, MOVEMENT_STEP } from "../../shared/movement.ts";
import { MovementPrediction } from "../src/scenes/MovementPrediction.ts";

const start = { x: 2.5, y: 7.5, angle: 0, inputAck: 0 };
const moving = { forward: 1, strafe: 0, turn: 1 };

test("walks and turns before a server patch, then replays only unacknowledged inputs", () => {
  const movement = new MovementPrediction();
  movement.reconcile(start, CITY_MAP);
  const half = movement.advance(moving, MOVEMENT_STEP / 2, CITY_MAP);
  assert.ok(half.pose.x > start.x && half.pose.angle > start.angle);
  assert.equal(half.commands.length, 0);
  const { commands, pose } = movement.advance(moving, MOVEMENT_STEP * 2.5, CITY_MAP);
  assert.equal(commands.length, 3);
  const server = { ...start };
  applyMovement(server, commands[0], MOVEMENT_STEP, CITY_MAP);
  server.inputAck = commands[0].sequence;
  movement.reconcile(server, CITY_MAP);
  const replayed = movement.advance(moving, 0, CITY_MAP).pose;
  for (const key of ["x", "y", "angle"]) assert.ok(Math.abs(pose[key] - replayed[key]) < 1e-10);
  const stopped = movement.advance({ forward: 0, strafe: 0, turn: 0 }, MOVEMENT_STEP, CITY_MAP);
  assert.deepEqual(stopped.pose, replayed);
  assert.equal(stopped.commands.length, 0);
});

test("prediction applies the same building collision as the server", () => {
  const movement = new MovementPrediction();
  movement.reconcile({ x: 2.81, y: 3.5, angle: 0, inputAck: 0 }, CITY_MAP);
  const { pose } = movement.advance({ forward: 1, strafe: 0, turn: 0 }, MOVEMENT_STEP, CITY_MAP);
  assert.equal(pose.x, 2.81);
});
