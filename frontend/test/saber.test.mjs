import test from "node:test";
import assert from "node:assert/strict";
import { saberPose, swingDuration } from "../src/game/saberMotion.ts";
import { WEAPONS } from "../../shared/weapons.ts";

test("both swings return to guard before another attack and respect reduced motion", () => {
  const guard = saberPose(0, false, false);
  assert.equal(swingDuration, WEAPONS.lightsaber.cooldown);
  for (const back of [false, true]) {
    for (let frame = 0; frame <= 100; frame++) {
      const age = (frame * swingDuration) / 100;
      const full = saberPose(age, back, false);
      const reduced = saberPose(age, back, true);
      assert.ok(full.z < -0.3);
      assert.ok(Math.abs(reduced.roll - guard.roll) <= Math.abs(full.roll - guard.roll) + 1e-6);
    }
    const end = saberPose(swingDuration, back, false);
    for (const key in guard) assert.ok(Math.abs(guard[key] - end[key]) < 1e-6);
  }
  assert.ok(saberPose(0.18, false, false).roll > 50);
  assert.ok(saberPose(0.18, true, false).roll < -40);
});
