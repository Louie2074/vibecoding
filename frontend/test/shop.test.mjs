import assert from "node:assert/strict";
import { test } from "node:test";
import { Campaign } from "../src/Campaign.ts";

function tick(run, frames) {
  for (let i = 0; i < frames; i++) run.advance({ forward: 0, turn: 0, strafe: 0 });
}
function visit(run) {
  Object.assign(run.graham, { x: 12.5, y: 29.5, angle: 0 });
  assert.match(run.interaction.label, /Shop/);
  run.interaction.perform();
  assert.ok(run.frozen);
}
test("kills drop blood, nearby and distant collections credit exactly once", () => {
  for (const distance of [2, 6]) {
    const run = new Campaign("Campaign", "Story", 42);
    run.zombies.set("zombie-99", {
      x: run.graham.x + distance,
      y: run.graham.y,
      health: 1,
      nextAttackAt: 0,
      kind: "walker",
    });
    assert.ok(run.fire().kill);
    assert.equal(run.bloodDrops.length, 1);
    tick(run, 30);
    assert.equal(run.bloodPoints, distance === 2 ? 10 : 0);
    tick(run, 300);
    assert.equal(run.bloodPoints, 10);
    assert.equal(run.bloodDrops.length, 0);
  }
});
test("shop freezes combat, rejects invalid purchases and enforces damage cap", () => {
  const run = new Campaign();
  run.bloodPoints = 165;
  assert.equal(run.buy("upgrade"), false);
  visit(run);
  tick(run, 60);
  assert.equal(run.clock, 0);
  assert.equal(run.buy("unknown"), false);
  for (let i = 0; i < 3; i++) assert.ok(run.buy("upgrade"));
  assert.equal(run.bloodPoints, 0);
  assert.equal(run.buy("rifle"), false);
  run.bloodPoints = 200;
  assert.equal(run.buy("upgrade"), false);
  assert.equal(run.bloodPoints, 200);
  run.shopping = false;
  Object.assign(run.graham, { x: 2.5, y: 7.5, angle: 0 });
  run.zombies.set("zombie-99", { x: 4.5, y: 7.5, health: 2, nextAttackAt: 0 });
  assert.ok(run.fire().kill);
  assert.equal(new Campaign().ranks.size, 0);
});
test("two-slot trades leave recoverable weapons in the safehouse", () => {
  const run = new Campaign("Campaign", "Standard", 42, true);
  run.bloodPoints = 100;
  visit(run);
  assert.ok(run.buy("smg"));
  assert.equal(run.buy("smg"), false);
  assert.ok(run.buy("rifle"));
  assert.equal(run.bloodPoints, 10);
  assert.equal(run.graham.weaponType, "rifle");
  run.shopping = false;
  const dropped = run.weaponPickups.get("dropped-smg");
  Object.assign(run.graham, { x: dropped.x, y: dropped.y });
  assert.equal(run.interaction.label, "Pick up smg");
  run.interaction.perform();
  assert.equal(run.graham.weaponType, "smg");
});
