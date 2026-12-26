import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign, ALLIES } from "../src/Campaign.ts";
import { readProfile } from "../src/profile.ts";
const idle = { forward: 0, strafe: 0, turn: 0 };
function tick(run, n) {
  for (let i = 0; i < n; i++) run.advance(idle);
}
test("campaign unlocks survive retry without affecting Daily and Survival", () => {
  const saved = readProfile(JSON.stringify({ version: 2, campaignTier: 3 })).campaignTier;
  assert.equal(readProfile('{"version":2,"campaignTier":999}').campaignTier, 1);
  for (const mode of ["Campaign", "Daily", "Survival"]) {
    const c = new Campaign(mode, "Standard", 42, false, saved);
    assert.equal(c.tier, mode === "Campaign" ? 3 : 1);
    assert.equal(c.stock.filter((item) => item.locked).length, mode === "Campaign" ? 0 : 8);
  }
  const c = new Campaign();
  Object.assign(c.graham, { x: 12.5, y: 29.5 });
  c.bloodPoints = 300;
  c.interaction.perform();
  assert.equal(c.buy("laser"), false);
  assert.equal(c.bloodPoints, 300);
  c.wave = 2;
  assert.ok(c.buy("marksman"));
  assert.equal(c.buy("railgun"), false);
});
test("laser vents after 40 ticks of fire and preserves shock ammo", () => {
  const c = new Campaign();
  c.kit.give("laser");
  c.shock = 12;
  tick(c, 14);
  for (let i = 0; i < 40; i++) {
    assert.ok(c.fire());
    tick(c, 3);
  }
  assert.equal(c.shock, 12);
  assert.ok(c.venting);
  assert.equal(c.fire(), undefined);
  assert.equal(c.firingLaser, false);
  tick(c, 120);
  assert.equal(c.laserHeat, 0);
  assert.ok(c.fire());
});
test("levels stage NPCs and bank outstanding blood before departure", () => {
  const c = new Campaign("Campaign", "Standard", 42);
  const present = () => Object.keys(ALLIES).filter((id) => c.activeAlly(id));
  assert.deepEqual(present(), ["ben"]);
  c.inWave = c.quota - 1;
  c.zombies.set("last", { x: 4, y: 7.5, health: 1, nextAttackAt: 0 });
  c.bloodDrops.push({ x: 30, y: 30, value: 25, born: 0 });
  c.fire();
  assert.equal(c.stage, "horde");
  Object.assign(c.graham, c.mission);
  c.interaction.perform();
  assert.equal(c.stage, "boss");
  assert.equal(c.offers.length, 0);
  const boss = c.zombies.get(c.guardian.id);
  Object.assign(c.graham, { x: 2.5, y: 7.5, angle: 0 });
  Object.assign(boss, { x: 4, y: 7.5, health: 1 });
  c.nextShotAt = 0;
  c.fire();
  assert.equal(c.bloodPoints, 85);
  assert.equal(c.bloodDrops.length, 0);
  assert.equal(c.level, 2);
  assert.equal(c.graham.y, 29.5);
  assert.deepEqual(present(), ["doug"]);
  c.wave = 4;
  assert.deepEqual(present(), ["louis"]);
  c.stage = "rescue";
  assert.deepEqual(present(), []);
  c.stage = "extract";
  assert.deepEqual(present(), ["aiden"]);
});

import { worlds, shop } from "../../shared/worlds.ts";
import { cityCell, distancesFrom } from "../src/zombieRoutes.ts";
import { MOVEMENT_STEP } from "../../shared/movement.ts";
test("separate maps connect gates and objectives while protecting the same shop", () => {
  assert.equal(new Set(worlds.map((w) => w.grid.join(""))).size, 5);
  const c = new Campaign();
  for (const [i, w] of worlds.entries()) {
    c.wave = i + 1;
    assert.equal(c.world, w);
    Object.assign(c.graham, { x: 12.5, y: 29.5 });
    assert.ok(c.sheltered);
    assert.ok(w.rooms.includes(shop));
    const paths = distancesFrom(c.graham, w.grid);
    for (const { x, y, dx, dy } of w.gates)
      assert.ok(paths[cityCell({ x: x + dx, y: y + dy })] > 0, w.name + " gate " + x + "," + y);
    if (c.mission) assert.ok(paths[cityCell(c.mission)] > 0);
    for (let y = shop.y; y < shop.bottom; y++)
      for (let x = shop.x; x < shop.right; x++) assert.notEqual(w.enemies[y][x], "0");
  }
});
test("beacon progress pauses outside the zone and summons Bloom after the horde", () => {
  const c = new Campaign();
  c.wave = 2;
  c.spawned = c.inWave = c.quota;
  const beacon = c.mission;
  Object.assign(c.graham, beacon);
  tick(c, Math.round(3 / MOVEMENT_STEP));
  const held = c.hold;
  assert.ok(held > 2.9);
  Object.assign(c.graham, { x: 12.5, y: 29.5 });
  tick(c, 60);
  assert.equal(c.hold, held);
  assert.equal(c.stage, "horde");
  Object.assign(c.graham, beacon);
  tick(c, Math.ceil(3 / MOVEMENT_STEP) + 2);
  assert.equal(c.stage, "boss");
  assert.ok(c.zombies.get("zombie-bloom").elite);
});

for (const [wave, distance, cue, count] of [
  [1, 1.6, "warden-smash", 0],
  [1, 4, "warden-rush", 0],
  [2, 4, "bloom-spit", 3],
  [2, 4, "bloom-spit", 5],
]) {
  test(`${cue} telegraphs and releases once at ${distance} m (${count} projectiles)`, () => {
    const c = new Campaign("Campaign", "Standard", 42);
    c.wave = wave;
    c.startBossFight();
    const boss = c.zombies.get(c.guardian.id);
    const name = cue.split("-")[0];
    assert.ok(c.events.includes(name + "-entry"));
    Object.assign(c.graham, { x: 8.5, y: wave === 1 ? 7.5 : 22.5 });
    Object.assign(boss, { x: 8.5, y: c.graham.y + distance, nextAttackAt: 0 });
    if (count === 5) boss.health = 12;
    tick(c, 1);
    assert.ok(boss.action);
    assert.ok(c.events.includes(name + "-wind"));
    const at = boss.action.at;
    tick(c, Math.floor(0.5 / MOVEMENT_STEP));
    assert.ok(!c.events.includes(cue));
    assert.ok(c.clock < at);
    c.paused = true;
    const clock = c.clock;
    tick(c, 60);
    assert.equal(c.clock, clock);
    c.paused = false;
    tick(c, Math.ceil(0.42 / MOVEMENT_STEP));
    assert.ok(c.clock >= at);
    assert.equal(c.events.filter((e) => e === cue).length, 1);
    assert.equal(c.projectiles.length, count);
  });
}

function citadelBoss(health) {
  const c = new Campaign("Campaign", "Standard", 42);
  c.wave = 5;
  c.startBossFight();
  Object.assign(c.graham, { x: 22.5, y: 16.5, angle: 0 });
  const z = c.zombies.get(c.guardian.id);
  Object.assign(z, { x: 26.5, y: 16.5, health, nextAttackAt: 0 });
  return { c, z };
}

test("Siren changes weapons at each core break and cleans up on defeat", () => {
  const { c, z } = citadelBoss(32.1);
  for (const [hp, attack] of [
    [32.1, "salvo"],
    [16.1, "ram"],
    [0.1, "pulse"],
  ]) {
    z.health = hp;
    tick(c, 24);
    assert.equal(z.action.attack, attack);
    c.fire();
    assert.equal(c.zombies.get(c.guardian.id)?.action?.attack, undefined);
  }
  assert.equal(c.events.filter((x) => x === "siren-shift").length, 2);
  assert.ok(c.events.includes("siren-fall"));
  assert.equal(c.stage, "rescue");
  assert.equal(c.projectiles.length + c.zombies.size, 0);
});

test("jumping during the last pulse warning avoids ground damage", () => {
  for (const jump of [true, false]) {
    const { c } = citadelBoss(16);
    tick(c, 46);
    assert.equal(c.threat.hint, "JUMP NOW");
    c.advance({ ...idle, jump });
    tick(c, 17);
    assert.equal(c.stats.damage, 0);
    assert.equal(c.kit.armor, jump ? 25 : 10);
    assert.equal(c.events.filter((e) => e === "siren-pulse").length, 1);
  }
});

test("all modes bring three enemies into play in the first four seconds", () => {
  for (const mode of ["Campaign", "Survival", "Daily"]) {
    const c = new Campaign(mode, "Standard", 42);
    tick(c, 60);
    assert.equal(c.zombies.size, 1);
    tick(c, 180);
    assert.ok(c.zombies.size >= 3);
  }
});
test("walkers navigate from every gate to the level spawn", () => {
  for (const [i, w] of worlds.entries()) {
    for (const g of w.gates) {
      const c = new Campaign();
      c.wave = i + 1;
      c.spawned = c.quota;
      Object.assign(c.graham, { x: c.district.x, y: c.district.y });
      const walker = {
        x: g.x + 0.5 + g.dx * 0.78,
        y: g.y + 0.5 + g.dy * 0.78,
        health: 2,
        nextAttackAt: 0,
        kind: "walker",
      };
      c.zombies.set("walker", walker);
      for (let n = 0; n < 3600 && !walker.action; n++) c.advance(idle);
      assert.ok(walker.action, w.name + " " + g.x + "," + g.y);
    }
  }
});

test("a nearly overlapping pair cannot push one another across the street", () => {
  const c = new Campaign();
  const first = { x: 5, y: 7.5, health: 2, nextAttackAt: 1 };
  c.zombies.set("a", first);
  c.zombies.set("b", { ...first, x: 5 - 1.05 / 60, y: 7.50001 });
  tick(c, 1);
  assert.ok(Math.hypot(first.x - 5, first.y - 7.5) < 0.04);
});
