import test from "node:test";
import assert from "node:assert/strict";
import { Campaign, ALLIES } from "../src/Campaign.ts";
import { seedFor, sites, presets } from "../src/rules.ts";
import { readProfile, defaults } from "../src/profile.ts";
import { MEGHAN } from "../../shared/campaign.ts";
import { distancesFrom, cityCell } from "../src/zombieRoutes.ts";
import { ZOMBIE_GATES } from "../../shared/cityMap.ts";
import { EPSTEIN } from "../../shared/enemies.ts";
import { play } from "./routes.mjs";

const tick = (c, n, extra = {}) => {
  while (n--) c.advance({ turn: 0, forward: 0, strafe: 0, ...extra });
};
const target = (x = 5, y = 7.5, health = 2) => ({ x, y, health, nextAttackAt: 0 });
test("inventory, interruption and auto fallback conserve ammo", () => {
  const c = new Campaign(),
    k = c.kit;
  k.give("shotgun");
  tick(c, 14);
  const s = k.current;
  c.fire();
  assert.equal(s.mag, 5);
  c.reload();
  tick(c, 20);
  k.select("pistol");
  tick(c, 20);
  assert.equal(s.mag + s.reserve, 23);
  k.select("shotgun");
  tick(c, 14);
  c.reload();
  tick(c, 35);
  assert.equal(s.mag, 6);
  assert.equal(s.reserve, 17);
  s.mag = 0;
  s.reserve = 0;
  c.fire();
  assert.equal(c.graham.weaponType, "pistol");
  tick(c, 15);
  k.current.mag = 0;
  tick(c, 78);
  assert.equal(k.current.mag, 12);
});
test("pause freezes ammunition, movement, timers and enemies", () => {
  const c = new Campaign();
  tick(c, 180);
  c.fire();
  c.reload();
  c.paused = true;
  const state = () => JSON.stringify([c.time, c.graham, c.kit, [...c.zombies], c.stats]);
  const before = state();
  tick(c, 300, { forward: 1, sprint: true });
  c.fire();
  assert.equal(state(), before);
  c.paused = false;
  tick(c, 120, { forward: 1, sprint: true });
  assert.ok(c.kit.stamina < 3);
  tick(c, 120);
  assert.ok(c.kit.stamina > 3);
});
test("one trigger counts once even when pellets split and blade sweeps", () => {
  for (const name of ["shotgun", "lightsaber"]) {
    const c = new Campaign();
    c.kit.give(name);
    tick(c, 15);
    c.zombies.set("a", target(4, 7.1, 1));
    c.zombies.set("b", target(4, 7.9, 1));
    c.fire();
    assert.equal(c.graham.kills, 2);
    assert.equal(c.stats.hits, 1);
    assert.equal(c.accuracy, 100);
  }
});
test("wall occlusion, nearest target and boss cleanup", () => {
  const c = new Campaign();
  c.zombies.set("near", target());
  c.zombies.set("far", target(7));
  c.fire();
  assert.equal(c.zombies.get("far").health, 2);
  tick(c, 16);
  c.zombies.clear();
  c.graham.angle = -Math.PI / 2;
  c.zombies.set("blocked", target(2.5, 1.5));
  assert.equal(c.fire().hit, false);
  tick(c, 16);
  c.graham.angle = 0;
  c.stage = "boss";
  c.zombies.set(EPSTEIN.id, target(5, 7.5, 1));
  c.projectiles.push({ x: 7, y: 7, dx: 1, dy: 0 });
  c.pools.push({ x: 3, y: 7, until: 10 });
  c.fire();
  assert.equal(c.stage, "rescue");
  assert.equal(c.pools.length + c.projectiles.length + c.zombies.size, 0);
});
test("reward cannot be claimed twice, relay pauses when leaving", () => {
  const c = new Campaign();
  const oldLocker = { x: 8.5, y: 16.5 };
  Object.assign(c.graham, oldLocker);
  assert.equal(c.interaction, undefined);
  Object.assign(c.graham, sites.relay);
  assert.equal(c.interaction, undefined);
  c.wave = 2;
  c.interaction.perform();
  tick(c, 120);
  const progress = c.relay;
  Object.assign(c.graham, oldLocker);
  tick(c, 60);
  assert.equal(c.relay, progress);
  Object.assign(c.graham, sites.relay);
  tick(c, 250);
  assert.equal(c.stats.side, 50);
  assert.equal(c.activeSite("relay"), false);
});
test("seeded offers are unique and progression freezes until picked", () => {
  const c = new Campaign("Campaign", "Standard", 19);
  c.undeadRemaining -= c.quota - 1;
  c.inWave = c.quota - 1;
  c.zombies.set("a", target(5, 7.5, 1));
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
  assert.equal(new Set(c.offers).size, 3);
  const before = c.time;
  tick(c, 180);
  assert.equal(c.time, before);
  const option = c.offers[0];
  c.choose(option);
  c.choose("armor");
  assert.equal(c.offers.length, 0);
  assert.equal(c.wave, 2);
});
test("all gates and objectives connect to spawn", () => {
  const c = new Campaign(),
    map = distancesFrom(c.graham);
  for (const p of [
    MEGHAN,
    ...Object.values(ALLIES),
    ...Object.values(sites),
    { x: 12.5, y: 29.5 },
    ...ZOMBIE_GATES.map((g) => ({ x: g.x + g.dx, y: g.y + g.dy })),
  ])
    assert.ok(map[cityCell(p)] >= 0);
});
test("daily UTC boundary, versioned and malformed local data", () => {
  assert.equal(seedFor("Daily", new Date("2026-01-02T00:01Z")), 120260102);
  for (const raw of ["{", "null", '{"version":2,"settings":{"fov":501,"controls":"bad"}}'])
    assert.deepEqual(readProfile(raw).settings, defaults);
});
test("repeated runs and multiple difficulty seeds respect caps", () => {
  for (const difficulty of Object.keys(presets))
    for (const seed of [42, 88, 173]) {
      const result = play("Campaign", difficulty, seed);
      assert.ok(result.peak <= presets[difficulty].cap);
      assert.ok(["overrun", "cleared"].includes(result.stage), JSON.stringify(result));
    }
  for (const mode of ["Campaign", "Survival", "Daily"]) {
    const c = new Campaign(mode);
    tick(c, 60 * 180);
    assert.equal(c.stage, "overrun");
  }
});
test("standard precision weapon routes, seeded survival through first boss and seeded Daily repeatability", () => {
  const scores = new Set();
  for (const route of ["pistol", "shotgun", "rifle"]) {
    const result = play("Campaign", "Standard", 42, route, 300, false, true);
    assert.equal(result.stage, "cleared");
    scores.add(result.points);
  }
  assert.equal(scores.size, 3);
  const run = play("Survival", "Standard", 42, "pistol", 300, false, true);
  assert.equal(run.wave, 5);
  assert.equal(run.stage, "overrun");
  const daily = play("Daily", "Standard", 42, "pistol", 300, false, true);
  assert.equal(daily.wave, 5);
  assert.equal(daily.stage, "overrun");
  for (const mode of ["Survival", "Daily"])
    assert.equal(play(mode, "Standard", 42, "prepared", 300, false, true).wave, 7);
  assert.deepEqual(daily, play("Daily", "Standard", 42, "pistol", 300, false, true));
  assert.deepEqual(run, play("Survival", "Standard", 42, "pistol", 300, false, true));
});
test("a telegraphed runner commits to a direction and can be dodged", () => {
  const c = new Campaign();
  const z = { ...target(), kind: "runner" };
  c.zombies.set("runner", z);
  tick(c, 2);
  assert.match(c.warning, /RUSH/);
  const before = z.x;
  c.graham.y = 9.4;
  tick(c, 65);
  assert.ok(z.x < before);
  assert.equal(c.graham.health, 50);
});
test("spitter leaves a finite hazard and brute cannot hit behind cover", () => {
  const c = new Campaign();
  c.zombies.set("spitter", { ...target(), kind: "spitter" });
  tick(c, 98);
  assert.equal(c.pools.length, 1);
  c.zombies.clear();
  tick(c, 200);
  assert.equal(c.pools.length, 0);
  const b = new Campaign();
  b.zombies.set("brute", { ...target(3.6), kind: "brute" });
  tick(b, 1);
  assert.match(b.warning, /SLAM/);
  b.graham.y = 1.5;
  tick(b, 58);
  assert.equal(b.graham.health, 50);
});
test("phase two charge hits a wall and creates a damage window", () => {
  const c = new Campaign();
  c.stage = "boss";
  const boss = { ...target(5, 7.5, 22), kind: "boss" };
  c.zombies.set(EPSTEIN.id, boss);
  tick(c, 2);
  assert.match(c.warning, /CHARGE/);
  c.graham.y = 9.4;
  tick(c, 86);
  assert.ok(boss.x >= 1 && boss.rest > c.time);
  assert.equal(c.graham.health, 50);
});
test("same seed gives identical first encounters, independent of camera and effects", () => {
  const groups = Array.from({ length: 2 }, () => {
    const c = new Campaign("Daily", "Nightmare", 120261110);
    tick(c, 400);
    return [...c.zombies];
  });
  assert.ok(groups[0].length > 0);
  assert.deepEqual(...groups);
});
test("rate limits, sprint recovery, ammo and perk caps survive repeated input", () => {
  const c = new Campaign();
  c.fire();
  for (let i = 0; i < 100; i++) c.fire();
  assert.equal(c.kit.current.mag, 11);
  c.kit.give("rifle");
  for (let i = 0; i < 2600 && !c.finished; i++) {
    c.fire();
    tick(c, 1);
    assert.ok(c.kit.current.mag >= 0 && c.kit.current.reserve >= 0);
  }
  const k = new Campaign().kit;
  for (let i = 0; i < 260; i++) k.tick(1 / 60, true, false);
  assert.equal(k.sprint, false);
  for (let i = 0; i < 360; i++) k.tick(1 / 60, false, false);
  assert.equal(k.stamina, 4);
  k.perks.add("loader");
  k.perks.add("loader");
  k.current.mag = 4;
  k.reload();
  assert.ok(Math.abs(k.duration - 0.84) < 1e-6);
});

test("full and two-slot loadouts retain ammo through shop trades", () => {
  for (const limited of [true, false]) {
    const c = new Campaign("Campaign", "Standard", 42, limited);
    c.kit.give("shotgun");
    tick(c, 14);
    c.fire();
    const shellCount = c.kit.current.mag;
    Object.assign(c.graham, { x: 12.5, y: 29.5 });
    c.bloodPoints = 55;
    c.interaction.perform();
    assert.ok(c.buy("rifle"));
    assert.equal(c.graham.weapons.length, limited ? 2 : 3);
    if (limited) assert.ok(c.buy("shotgun"));
    c.shopping = false;
    if (!limited) c.switchWeapon(-1);
    assert.equal(c.kit.current.mag, shellCount);
    assert.equal(c.kit.current.reserve, 18);
  }
});

test("two empty slots recover a pistol without leaving a duplicate pickup", () => {
  const c = new Campaign("Campaign", "Standard", 77, true);
  c.kit.give("shotgun");
  c.switchWeapon();
  Object.assign(c.graham, { x: 12.5, y: 29.5 });
  c.bloodPoints = 55;
  c.interaction.perform();
  assert.ok(c.buy("rifle"));
  assert.ok(c.stock.some((item) => item.id === "pistol" && item.cost === 0));
  c.shopping = false;
  Object.assign(c.graham, { x: 2.5, y: 7.5 });
  for (const gun of c.kit.weapons.values()) gun.mag = gun.reserve = 0;
  c.fire();
  assert.equal(c.graham.weaponType, "pistol");
  assert.ok(!c.stock.some((item) => item.id === "pistol"));
  assert.equal(c.graham.weapons.length, 2);
  assert.equal(c.kit.weapons.size, 2);
  assert.equal(c.kit.current.reserve, Infinity);
});
