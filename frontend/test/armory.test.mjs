import { test } from "node:test";
import assert from "node:assert/strict";
import { WEAPONS } from "../../shared/weapons.ts";
import { WEAPON_POSE, mechanism, customArm } from "../src/game/armory.ts";
import { synthesize, reloadStage } from "../src/scenes/armSounds.ts";

const ids = Object.keys(WEAPON_POSE);

test("each custom weapon returns to its rest pose and crosses all three reload cues with Fast Hands", () => {
  assert.equal(ids.length, 10);
  assert.equal(customArm("pistol"), false);
  const poses = new Set();
  for (const id of ids) {
    assert.ok(customArm(id));
    const rest = mechanism(id, 0, 0);
    const done = mechanism(id, 1, 0);
    for (const key of ["pitch", "yaw", "roll", "tilt", "out", "open", "rack"]) {
      assert.equal(done[key], rest[key], id + " " + key);
    }
    const duration = WEAPONS[id].reload * 0.7;
    const stages = new Set();
    for (let t = 0; t < duration; t += 0.05) stages.add(reloadStage(id, t / duration));
    assert.deepEqual([...stages], [0, 1, 2, 3]);
    poses.add(JSON.stringify(mechanism(id, 0.4, 0)));
  }
  assert.equal(poses.size, ids.length);
});

test("all forty gunshot and mechanical cues have unique, audible, bounded waveforms", () => {
  const signatures = new Set();
  for (const id of ids) {
    for (let stage = 0; stage < 4; stage++) {
      const samples = synthesize(id, stage, 44100);
      assert.ok(samples.every((sample) => Math.abs(sample) < 0.5));
      assert.ok(samples.some((sample) => Math.abs(sample) > 0.1));
      assert.ok(Math.abs(samples.at(-1)) < 0.005);
      signatures.add(samples.slice(0, 1024).join(","));
    }
  }
  assert.equal(signatures.size, 40);
});
