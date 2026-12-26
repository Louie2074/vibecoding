import { test } from "node:test";
import assert from "node:assert/strict";
import { attackPose, legPose } from "../src/game/infected.ts";
test("each attack winds up, peaks at its simulation deadline and recovers", () => {
  for (const duration of [0.45, 0.56, 0.72, 0.85, 1.55]) {
    const a = { duration, at: 5 };
    assert.ok(attackPose(a, 5 - duration).load < 1e-8);
    assert.equal(attackPose(a, 5 - duration * 0.28).load, 1);
    assert.deepEqual(attackPose(a, 5), { load: 0, hit: 1 });
    assert.deepEqual(attackPose(a, 5.5), { load: 0, hit: 0 });
  }
});
test("ankle targets stay grounded across the stance and swing cycles", () => {
  for (const runner of [true, false])
    for (let i = 0; i <= 80; i++) {
      const t = (i * Math.PI) / 40;
      const step = Math.sin(t),
        lift = Math.max(0, Math.cos(t));
      const y = 0.829 - (runner ? 0.084 : 0.052) * step * step - 0.078 - lift * (runner ? 0.206 : 0.112);
      const z = step * (runner ? 0.325 : 0.264);
      const { hip, knee } = legPose(y, z);
      const a = (hip * Math.PI) / 180,
        b = ((hip + knee) * Math.PI) / 180;
      assert.ok(Math.abs(0.385 * Math.cos(a) + 0.371 * Math.cos(b) - y) < 0.001);
      assert.ok(Math.abs(0.385 * Math.sin(a) + 0.371 * Math.sin(b) + z) < 0.001);
    }
});
