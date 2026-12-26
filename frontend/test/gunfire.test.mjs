import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { WEAPONS } from "../../shared/weapons.ts";
import { eyeHeight } from "../../shared/movement.ts";

function equip(name) {
  const c = new Campaign();
  c.kit.give(name);
  c.kit.switching = 0;
  return c;
}
function target(c, distance, kind = "walker") {
  c.zombies.set("zombie-" + distance, {
    x: c.graham.x + distance,
    y: c.graham.y,
    kind,
    health: 1,
    nextAttackAt: 10,
  });
}
test("firearms report one trail per pellet, while melee and beam retain their own visuals", () => {
  for (const [name, w] of Object.entries(WEAPONS)) {
    const c = equip(name);
    target(c, 1.5);
    const shot = c.fire();
    assert.equal(shot.rays.length, ["laser", "lightsaber"].includes(name) ? 0 : w.pellets, name);
    assert.equal(shot.impacts.length, 1, name);
    assert.equal(shot.impacts[0].lethal, w.damage >= 1 || w.pellets > 1, name);
    assert.equal(c.fire(), undefined);
  }
});
test("regular rounds stop at the closest victim and piercing rounds report both impacts", () => {
  for (const name of ["pistol", "railgun"]) {
    const c = equip(name);
    target(c, 5);
    target(c, 3, "plated");
    const shot = c.fire();
    assert.equal(shot.impacts.length, name === "railgun" ? 2 : 1);
    assert.ok(shot.impacts.some((h) => h.metal));
    if (name === "pistol") assert.equal(shot.rays[0].x, c.graham.x + 3);
    else assert.ok(shot.rays[0].x > c.graham.x + 5);
  }
});
test("misses stop at solid surfaces and empty air never produces sparks", () => {
  const c = equip("pistol");
  c.graham.angle = Math.PI;
  const [wall] = c.fire().rays;
  assert.ok(wall.surface && wall.x > 1 && wall.x < 1.06);
  const down = equip("rifle");
  down.graham.pitch = -Math.PI / 4;
  const [floor] = down.fire().rays;
  assert.ok(floor.surface && floor.y > 0 && floor.y < 0.05);
  assert.ok(Math.abs(floor.x - down.graham.x - eyeHeight(down.graham)) < 0.05);
  assert.equal(equip("pistol").fire().rays[0].surface, false);
});
test("aim tightens pellet fan and shock rounds consume one charge", () => {
  const fire = (aim) => {
    const c = equip("shotgun");
    c.kit.aim = aim;
    c.shock = 2;
    const shot = c.fire();
    assert.equal(c.shock, 1);
    assert.ok(shot.charged);
    return Math.abs(shot.rays[0].z - c.graham.y);
  };
  assert.ok(fire(true) < fire(false));
});
