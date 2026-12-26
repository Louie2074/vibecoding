import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { encode, decode } from "../src/checkpoints.ts";
import { cityCell, distancesFrom } from "../src/zombieRoutes.ts";
import { tileAt } from "../../shared/cityMap.ts";

const idle = { forward: 0, strafe: 0, turn: 0 };
function advance(c, count, input = idle) {
  for (let i = 0; i < count; i++) c.advance(input);
}
function encounter() {
  const c = new Campaign("Campaign", "Standard", 37);
  c.nextSpawnAt = 100;
  Object.assign(c.graham, { x: 8, y: 8 });
  return c;
}
function walker(c, x, y) {
  const z = { x, y, health: 3, kind: "walker", nextAttackAt: 0 };
  c.zombies.set("zombie-" + (c.zombies.size + 1), z);
  return z;
}

test("a pack brackets the street and cuts ahead of lateral movement", () => {
  const c = encounter();
  walker(c, 3, 8);
  const lead = walker(c, 4, 8);
  const left = walker(c, 12, 8);
  const right = walker(c, 13, 8);
  c.advance({ ...idle, strafe: 1 });
  assert.ok(lead.y > 8.005);
  assert.ok(left.y < 8 && right.y > 8);
});

test("air shots lock the launch vector, survive a save and can be dodged", () => {
  const c = encounter();
  Object.assign(c.graham, { suited: true, altitude: 6.4 });
  walker(c, 4, 8);
  const hover = { ...idle, thrust: true };
  advance(c, 1, hover);
  assert.match(c.threat.hint, /AIR SHOT/);
  advance(c, 45, hover);
  assert.ok(c.projectiles[0].height > 1.15);
  const dodge = decode(encode(c));
  assert.ok(dodge);
  advance(c, 50, hover);
  assert.equal(c.graham.health, 87);
  advance(dodge, 50);
  assert.equal(dodge.graham.health, 100);
});

test("reinforcements arrive earlier and the extra is outside the kill quota", () => {
  const c = new Campaign("Campaign", "Standard", 42);
  const quota = c.left;
  advance(c, 169);
  assert.equal(c.zombies.size, 4);
  assert.equal([...c.zombies.values()].filter(z => z.extra).length, 1);
  assert.equal(c.left, quota);
});

test("ambush spots are reachable, clear of the shop and spread beyond fixed gates", () => {
  for (let i = 0; i < 5; i++) {
    const c = new Campaign("Survival", "Standard", 42, false, 1, i);
    const paths = distancesFrom(c.graham, c.world.enemies);
    const spots = new Set();
    for (let j = 0; j < 8; j++) {
      const point = c.gate(j * Math.PI / 4);
      assert.equal(tileAt(point.x, point.y, c.world.enemies), "0");
      assert.ok(paths[cityCell(point)] >= 4);
      if (point.x % 1 === 0.5 && point.y % 1 === 0.5) spots.add(cityCell(point));
      walker(c, point.x, point.y);
    }
    assert.ok(spots.size >= 2, c.world.name);
  }
});

test("breaking sight cancels a throw and the safehouse blocks incoming air shots", () => {
  const c = encounter();
  Object.assign(c.graham, { suited: true, altitude: 6.4 });
  walker(c, 4, 8);
  const hover = { ...idle, thrust: true };
  advance(c, 1, hover);
  assert.match(c.threat.hint, /AIR SHOT/);
  Object.assign(c.graham, { x: 4, y: 15 });
  advance(c, 45, hover);
  assert.equal(c.projectiles.length, 0);
  Object.assign(c.graham, { x: 12.5, y: 29.5, altitude: 1 });
  assert.ok(c.sheltered);
  c.projectiles.push({ x: 9.5, y: 29.5, height: 2, rise: 0.03, dx: 1, dy: 0 });
  advance(c, 25, hover);
  assert.equal(c.projectiles.length, 0);
  assert.equal(c.graham.health, 100);
});

test("walker swipes deal seven damage on Standard", () => {
  const c = encounter();
  walker(c, 8.7, 8);
  advance(c, 36);
  assert.equal(c.graham.health, 93);
});
