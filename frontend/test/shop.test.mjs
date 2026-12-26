import assert from "node:assert/strict";
import { test } from "node:test";
import { Campaign } from "../src/Campaign.ts";
import { shopRoute } from "../src/game/minimap.ts";
import { applyMovement } from "../../shared/movement.ts";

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
  visit(run);
  assert.ok(run.buy("smg"));
  assert.equal(run.bloodPoints, 10);
  assert.equal(run.graham.weaponType, "smg");
});

test("the same 15 shop weapons can be bought, fired and reloaded in every mode", () => {
  for (const mode of ["Campaign", "Survival", "Daily"]) {
    const catalog = new Campaign(mode).stock.slice(1);
    assert.equal(catalog.length, 15);
    const compare = ({ locked, ...item }) => ({ ...item, tier: locked.slice(-1) });
    assert.deepEqual(catalog.map(compare), new Campaign("Campaign").stock.slice(1).map(compare));
    for (const item of catalog) {
      const run = new Campaign(mode, "Standard", 42);
      run.wave = 3;
      assert.deepEqual(run.graham.weapons, ["pistol"]);
      run.bloodPoints = item.cost;
      visit(run);
      assert.ok(run.buy(item.id), item.id);
      assert.equal(run.bloodPoints, 0);
      run.shopping = false;
      Object.assign(run.graham, { x: 2.5, y: 1.5, angle: 0 });
      tick(run, 14);
      const target = { x: 4, y: 1.5, health: 50, nextAttackAt: 20 };
      run.zombies.set("test", target);
      const gun = run.kit.current,
        mag = gun.mag;
      assert.ok(run.fire().hit, item.id);
      assert.ok(target.health < 50);
      if (Number.isFinite(mag)) {
        assert.equal(gun.mag, mag - 1);
        assert.ok(run.kit.reload());
        tick(run, 200);
        assert.equal(gun.mag, mag);
      }
    }
  }
});
test("the safehouse blocks both entrances, charges and projectiles while the player can leave", () => {
  for (const mode of ["Campaign", "Survival", "Daily"]) {
    const run = new Campaign(mode, "Standard", 42);
    Object.assign(run.graham, { x: 10.25, y: 29.5, angle: Math.PI });
    const charge = { duration: 0.85, at: 0, dx: 1, dy: 0, distance: 4 };
    const runner = { x: 9.7, y: 29.5, kind: "runner", health: 2, nextAttackAt: 0, action: charge };
    const walker = { x: 12.5, y: 26.7, kind: "walker", health: 2, nextAttackAt: 0 };
    run.zombies.set("rush", runner);
    run.zombies.set("walk", walker);
    run.projectiles.push({ x: 9.95, y: 29.5, dx: 1, dy: 0 });
    tick(run, 180);
    assert.ok(runner.x < 10 && walker.y < 27);
    assert.equal(run.graham.health, 100);
    assert.equal(run.projectiles.length, 0);
    assert.equal(run.fire(), undefined);
    assert.equal(run.shove(), false);
    for (let i = 0; i < 20; i++) run.advance({ forward: 1, turn: 0, strafe: 0 });
    assert.equal(run.sheltered, false);
  }
});
test("railgun pierces lined-up targets but stops at walls", () => {
  const run = new Campaign();
  run.kit.give("railgun");
  Object.assign(run.graham, { x: 7.5, y: 12.5, angle: 0 });
  tick(run, 14);
  for (const x of [8.5, 12.5, 16.5]) run.zombies.set(String(x), { x, y: 12.5, health: 2, nextAttackAt: 0 });
  run.fire();
  assert.ok(!run.zombies.has("8.5") && !run.zombies.has("12.5"));
  assert.ok(run.zombies.has("16.5"));
});

test("Louis grants flight without bypassing the shop in any mode", () => {
  for (const mode of ["Campaign", "Survival", "Daily"]) {
    const run = new Campaign(mode);
    run.wave = 4;
    Object.assign(run.graham, { x: 25.5, y: 16.5 });
    run.interaction.perform();
    assert.ok(run.graham.suited);
    assert.deepEqual(run.graham.weapons, ["pistol"]);
    Object.assign(run.graham, { x: 12.5, y: 29.5, altitude: 5 });
    tick(run, 1);
    assert.ok(run.graham.altitude <= 1);
  }
});

test("the shop arrow leads from each spawn to an open shop with zero Blood Points", () => {
  for (const wave of [1, 2, 3, 4, 5]) {
    const c = new Campaign();
    c.wave = wave;
    const p = c.graham;
    Object.assign(p, { x: c.district.x, y: c.district.y });
    for (let n = 0; n < 900 && !c.sheltered; n++) {
      const { target } = shopRoute(c.world, p);
      assert.ok(target);
      p.angle = Math.atan2(target.y - p.y, target.x - p.x);
      applyMovement(p, { forward: 1, turn: 0, strafe: 0 }, 1 / 60, c.world.grid);
    }
    assert.equal(c.bloodPoints, 0);
    assert.equal(c.interaction.label, "Open Blood Shop");
    c.interaction.perform();
    assert.ok(c.shopping);
  }
});
