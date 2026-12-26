import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { decode, encode } from "../src/checkpoints.ts";
import { missionRoute } from "../src/game/minimap.ts";
import { distancesFrom, cityCell } from "../src/zombieRoutes.ts";
const idle = { forward: 0, turn: 0, strafe: 0 };
function tick(c, n) {
  for (let i = 0; i < n; i++) c.advance(idle);
}
test("every mission has a continuous gold route and one reachable hidden case", () => {
  for (let wave = 1; wave <= 5; wave++) {
    const c = new Campaign();
    c.wave = wave;
    const { x, y } = c.district;
    Object.assign(c.graham, { x, y });
    const path = missionRoute(c);
    assert.equal(cityCell(path.points.at(-1)), cityCell(c.mission));
    for (const pt of path.points) assert.equal(c.world.grid[Math.floor(pt.y)][Math.floor(pt.x)], "0");
    assert.ok(distancesFrom(c.graham, c.world.grid)[cityCell(c.deadDrop)] > 0);
    Object.assign(c.graham, c.deadDrop);
    const action = c.interaction;
    action.perform();
    action.perform();
    assert.equal(c.bloodPoints, 40);
    assert.equal(decode(encode(c)).deadDrop, undefined);
  }
});
function spawn(kind) {
  const c = new Campaign("Campaign", "Standard", 42);
  c.nextSpawnAt = 100;
  const z = { kind, x: 5.5, y: 7.5, health: 4, nextAttackAt: 0 };
  c.zombies.set("zombie-target", z);
  return { c, z };
}
test("armor halves body damage and volatile kills leave temporary pools", () => {
  const { c, z } = spawn("plated");
  c.fire();
  const plain = spawn("walker");
  plain.c.fire();
  assert.equal((4 - z.health) * 2, 4 - plain.z.health);
  const v = spawn("volatile");
  v.z.health = 1;
  v.c.fire();
  assert.equal(v.c.pools.length, 1);
  tick(v.c, 245);
  assert.equal(v.c.pools.length, 0);
});
test("howls can be interrupted and completed calls only trigger once", () => {
  const { c, z } = spawn("howler");
  tick(c, 1);
  assert.ok(z.action);
  c.fire();
  assert.equal(z.action, undefined);
  assert.equal(c.patrol, 0);
  const next = spawn("howler");
  tick(next.c, 100);
  assert.equal(next.z.called, true);
  tick(next.c, 160);
  assert.equal([...next.c.zombies.values()].filter((z) => z.extra).length, 2);
  assert.equal(next.c.patrol, 0);
});
test("the last core break locks at eight and the pulse leaves a central escape lane", () => {
  const c = new Campaign();
  c.wave = 5;
  c.startBossFight();
  const z = c.zombies.get(c.guardian.id);
  Object.assign(c.graham, { x: 8.5, y: 25.5 });
  Object.assign(z, { x: 12.5, y: 25.5, health: 8.1 });
  c.fire();
  assert.equal(z.health, 8);
  assert.equal(c.phase, 4);
  tick(c, 85);
  assert.equal(c.projectiles.length, 4);
  assert.ok(c.projectiles.every((p) => Math.abs(p.dy) > 0.3));
});
test("daily rules stay fixed and survival changes every three waves", () => {
  const daily = new Campaign("Daily", "Standard", 42);
  const survival = new Campaign("Survival", "Standard", 42);
  assert.equal(daily.modifier, survival.modifier);
  daily.wave = survival.wave = 4;
  assert.notEqual(daily.modifier, survival.modifier);
  assert.equal(new Campaign().modifier, "");
});
test("refuse malformed inventory, effects, and missing state during file transfer", () => {
  for (const mutate of [
    (s) => delete s.stats,
    (s) => s.projectiles.push({}),
    (s) => s.ranks.push(["pistol", 99]),
    (s) => s.bloodDrops.push(null),
  ]) {
    const data = JSON.parse(encode(new Campaign()));
    mutate(data.state);
    assert.equal(decode(JSON.stringify(data)), undefined);
  }
});
import { play } from "./routes.mjs";
test("Nightmare can be extracted with purchased upgrades and timed defenses across saves", () => {
  const result = play("Campaign", "Nightmare", 7, "prepared", 300, true, true);
  assert.equal(result.stage, "cleared");
  assert.ok(result.weapons.includes("rifle"));
});
test("existing saves from before hidden cases were added remain playable", () => {
  const data = JSON.parse(encode(new Campaign()));
  delete data.state.secrets;
  assert.ok(decode(JSON.stringify(data)).deadDrop);
});
