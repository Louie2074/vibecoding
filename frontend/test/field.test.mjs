import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { encode, decode } from "../src/checkpoints.ts";
import { achievements } from "../src/achievements.ts";
import { readProfile, profile, logShot, trackMastery, record } from "../src/profile.ts";
import { distancesFrom, cityCell } from "../src/zombieRoutes.ts";
import { sites } from "../src/rules.ts";

test("survival and daily arenas share accessible objectives and shop", () => {
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    const daily = new Campaign("Daily", "Standard", 120260101 + i);
    seen.add(daily.world.name);
    const c = new Campaign("Survival", "Standard", 12, false, 1, i);
    assert.equal(c.mapIndex, i);
    const distances = distancesFrom(c.graham, c.world.grid);
    for (const dest of [...Object.values(c.allies), ...Object.values(sites), { x: 12.5, y: 29.5 }])
      assert.ok(distances[cityCell(dest)] >= 0, c.world.name + JSON.stringify(dest));
    Object.assign(c.graham, { x: 12.5, y: 29.5 });
    assert.ok(c.atShop && c.sheltered);
  }
  assert.equal(seen.size, 5);
});
test("career logs real damage, not overkill or restored kills", () => {
  const c = new Campaign();
  c.zombies.set("zombie-1", { x: 4, y: 7.5, kind: "walker", health: 0.5, nextAttackAt: 10 });
  logShot(c.fire());
  assert.equal(profile.lifetime["pistol.damage"], 50);
  assert.equal(profile.lifetime["all.kills"], 1);
  assert.ok(trackMastery(c).includes("First blood"));
  assert.deepEqual(trackMastery(decode(encode(c))), []);
  assert.equal(profile.lifetime["all.kills"], 1);
  assert.deepEqual(readProfile(JSON.stringify({ ...profile, version: 2 })).lifetime, profile.lifetime);
  assert.deepEqual(readProfile('{"version":2,"lifetime":{"all.kills":-1}}').lifetime, {});
});
test("distinct badge requirements, full-run records exclude fresh Citadel", () => {
  const c = new Campaign();
  const rows = achievements(c);
  assert.ok(rows.length >= 30 && rows.every((r) => !r[2]));
  assert.equal(new Set(rows.map((r) => r[0])).size, rows.length);
  c.wave = 5;
  c.stage = "cleared";
  c.guardiansDown = 1;
  record(c);
  assert.equal(profile.lifetime["all.fastest"], undefined);
  assert.ok(!profile.badges.includes("Speedrunner"));
  c.guardiansDown = 5;
  record(c);
  assert.ok(profile.badges.includes("Speedrunner"));
});
const idle = { forward: 0, strafe: 0, turn: 0 };
function tick(c, n) {
  for (let i = 0; i < n; i++) c.advance(idle);
}
function duel(kind, x = 3.4) {
  const c = new Campaign("Campaign", "Standard", 42);
  c.nextSpawnAt = 999;
  const z = { kind, x, y: 7.5, health: 4, nextAttackAt: 0 };
  c.zombies.set("zombie-1", z);
  return { c, z };
}
test("a leech latches, survives a checkpoint and can be shaken off in any direction", () => {
  const { c, z } = duel("leech");
  tick(c, 38);
  assert.ok(z.latched && c.events.includes("leech"));
  const r = decode(encode(c));
  r.graham.angle = Math.PI;
  assert.ok(r.shove());
  assert.equal(r.zombies.get("zombie-1").latched, undefined);
  tick(r, 121);
  assert.equal(r.graham.health, 100);
  tick(c, 121);
  assert.ok(c.graham.health < 100);
});
test("crawler windup and stalker lateral approach lead to avoidable attacks", () => {
  for (const kind of ["crawler", "stalker"]) {
    const { c, z } = duel(kind, 6.5);
    tick(c, 20);
    if (kind === "stalker") assert.notEqual(z.y, 7.5);
    for (let i = 0; i < 400 && !z.action; i++) tick(c, 1);
    assert.ok(z.action?.swipe && c.events.includes(kind));
    c.graham.x = 1.3;
    tick(c, 35);
    assert.equal(c.graham.health, 100);
  }
});
test("armor breaks after four pistol body impacts, opening full damage", () => {
  const { c, z } = duel("plated", 5.5);
  for (let i = 0; i < 4; i++) {
    c.fire();
    tick(c, 15);
  }
  assert.equal(z.health, 2);
  assert.ok(z.broken);
  c.fire();
  assert.equal(z.health, 1);
});
test("assist cannot see behind walls, lock through the shop or force headshots", () => {
  const { c, z } = duel("walker", 5);
  c.graham.angle = 0.12;
  assert.ok(Math.abs(c.aimTarget() + 0.12) < 0.0001);
  assert.equal(c.graham.pitch, 0);
  z.x = -1;
  c.graham.angle = Math.PI;
  assert.equal(c.aimTarget(), undefined);
  Object.assign(c.graham, { x: 12.5, y: 29.5, angle: 0 });
  Object.assign(z, { x: 13.5, y: 29.5 });
  assert.equal(c.aimTarget(), undefined);
});
test("shop mod conflicts, reload opt-out, ammo, cooling and save migration", () => {
  const c = new Campaign("Campaign", "Standard", 42, false, 3);
  Object.assign(c.graham, { x: 12.5, y: 29.5 });
  c.bloodPoints = 900;
  c.interaction.perform();
  assert.ok(c.buy("rifle") && c.buy("piercer") && c.buy("refill"));
  assert.equal(c.kit.current.reserve, 60);
  assert.equal(c.bloodPoints, 785);
  assert.ok(!c.buy("suppressor") && !c.buy("piercer"));
  assert.ok(c.buy("laser") && c.buy("coolant"));
  assert.ok(!c.buy("piercer"));
  const r = decode(encode(c));
  assert.deepEqual(r.mods, c.mods);
  r.graham.x = 8.5;
  tick(r, 20);
  for (let i = 0; i < 40; i++) {
    r.fire();
    tick(r, 3);
  }
  assert.ok(r.venting);
  tick(r, 91);
  assert.ok(!r.venting);
  r.kit.select("pistol");
  r.kit.current.mag = 0;
  r.advance(idle, false);
  assert.equal(r.kit.reloadTime, 0);
  r.advance(idle, true);
  assert.ok(r.kit.reloadTime);
  const old = JSON.parse(encode(c));
  for (const key of ["guardiansDown", "arena", "noiseUntil", "noiseRadius", "mods", "tracking", "escapeAt"])
    delete old.state[key];
  assert.equal(decode(JSON.stringify(old)).mods.size, 0);
  old.state.mods = [["pistol", "coolant"]];
  assert.equal(decode(JSON.stringify(old)), undefined);
});
test("extraction timeout pauses, survives saves and duplicate interactions never award twice", () => {
  const c = new Campaign();
  c.wave = 5;
  c.stage = "extract";
  c.escapeAt = 1;
  Object.assign(c.graham, { x: 16.5, y: 34.5 });
  const r = decode(encode(c));
  r.paused = true;
  tick(r, 120);
  assert.equal(r.clock, 0);
  r.paused = false;
  tick(r, 61);
  assert.equal(r.stage, "overrun");
  const action = c.interaction;
  action.perform();
  const score = c.graham.points;
  action.perform();
  assert.equal(c.stage, "cleared");
  assert.equal(c.graham.points, score);
});
test("Survival cashout is one-shot and cannot give campaign rewards", () => {
  for (const mode of ["Campaign", "Survival", "Daily"]) {
    const c = new Campaign(mode);
    c.wave = 6;
    c.offers = ["medic"];
    assert.equal(c.evacuate(), mode === "Survival");
    assert.equal(c.evacuate(), false);
    assert.equal(c.graham.points, mode === "Survival" ? 100 : 0);
    assert.equal(achievements(c).find(([name]) => name === "Rescuer")[2], false);
  }
});
test("blade combo spends stamina and blade parry converts only incoming rounds", () => {
  const { c, z } = duel("walker", 4.5);
  c.kit.give("lightsaber");
  z.health = 20;
  tick(c, 15);
  for (const damage of [3, 3, 5]) {
    const shot = c.fire();
    assert.equal(shot.impacts[0].damage, damage);
    if (damage === 3) tick(c, 24);
  }
  assert.ok(c.kit.stamina < 4);
  c.projectiles.push({ x: 3.6, y: 7.5, dx: -1, dy: 0 }, { x: 3.6, y: 7.5, dx: 1, dy: 0 });
  c.shove();
  assert.equal(c.projectiles.length, 1);
  assert.equal(c.shock, 1);
});
test("enraged Warden telegraphs a second slam with a fresh deadline", () => {
  const c = new Campaign();
  c.startBossFight();
  const z = c.zombies.get(c.guardian.id);
  Object.assign(z, { x: 4, y: 7.5, health: 8, nextAttackAt: 0 });
  tick(c, 56);
  assert.ok(z.action.repeat && z.action.at > c.clock);
  tick(c, 50);
  assert.equal(c.events.filter((x) => x === "warden-smash").length, 2);
  assert.ok(!z.action);
});
test("pre-map binding migration retains custom actions and no duplicate keys", () => {
  const original = readProfile("").bindings;
  delete original.Map;
  original.Interact = "KeyM";
  const data = readProfile(JSON.stringify({ version: 2, bindings: original }));
  assert.equal(data.bindings.Interact, "KeyM");
  assert.notEqual(data.bindings.Map, "KeyM");
});
test("five optional defenses have routes, pause out of range and pay once across saves", () => {
  for (let i = 1; i <= 5; i++) {
    const c = new Campaign();
    c.wave = i;
    const job = c.job;
    c.tracking = "job";
    assert.equal(c.destination, job);
    assert.ok(distancesFrom(c.district, c.world.grid)[cityCell(job)] > 0);
    Object.assign(c.graham, { x: job.x, y: job.y });
    assert.equal(c.room.name, job.room);
    const a = c.interaction;
    assert.ok(a.label.includes(job.label));
    a.perform();
    a.perform();
    assert.equal(c.patrol, 2);
    c.patrol = 0;
    c.nextSpawnAt = 999;
    tick(c, 60);
    Object.assign(c.graham, { x: c.district.x, y: c.district.y });
    tick(c, 120);
    assert.ok(Math.abs(c.jobTime - 1) < 0.001);
    const r = decode(encode(c));
    Object.assign(r.graham, { x: job.x, y: job.y });
    tick(r, 400);
    assert.equal(r.stats.side, 60);
    assert.equal(r.job, undefined);
    assert.ok(decode(encode(r)).jobsDone.has(i));
  }
});
import { weaponGuide } from "../src/armoryGuide.ts";
import { WEAPONS } from "../../shared/weapons.ts";
import { defaults } from "../src/profile.ts";
import { perks } from "../src/kit.ts";
test("armory presents actual weapon values and compatible attachments", () => {
  for (const [id, w] of Object.entries(WEAPONS)) {
    const card = weaponGuide(id);
    assert.equal(card.stats[0][1], +(w.pellets * w.damage).toFixed(2));
    assert.equal(card.stats[3][1], w.range);
    const c = new Campaign();
    c.kit.give(id);
    assert.equal(
      card.mods.includes("suppressor"),
      c.equipment.some((i) => i.id === "suppressor"),
    );
  }
});
test("all perks can be applied once and durable effects persist through save", () => {
  for (const perk of Object.keys(perks)) {
    const c = new Campaign();
    c.kit.give("lightsaber");
    c.graham.health = 30;
    c.offers = [perk];
    c.choose(perk);
    const once = encode(c);
    c.choose(perk);
    assert.equal(encode(c), once);
    const r = decode(once);
    if (perk === "medic") assert.equal(r.graham.health, 75);
    else if (perk === "armor") assert.equal(r.kit.armor, 35);
    else if (perk === "credit") assert.equal(r.bloodPoints, 60);
    else assert.ok(r.kit.perks.has(perk), perk);
  }
});
test("audio and touch preferences migrate independently with safe bounds", () => {
  const r = readProfile(
    JSON.stringify({
      version: 2,
      settings: { master: 0, weapons: 32, enemies: 500, fireSize: 0, leftHand: true, vertical: 125 },
    }),
  );
  assert.equal(r.settings.enemies, defaults.enemies);
  assert.equal(r.settings.master, 0);
  assert.equal(r.settings.weapons, 32);
  assert.equal(r.settings.fireSize, defaults.fireSize);
  assert.ok(r.settings.leftHand);
  assert.equal(r.settings.vertical, 125);
});
test("automatic collection only spends a reachable ammo box once with finite reserve", () => {
  const c = new Campaign();
  const box = c.world.rooms.flatMap((r) => r.boxes).find((b) => b.item === "ammo");
  Object.assign(c.graham, { x: box.x, y: box.y });
  c.advance(idle, true, true);
  assert.ok(!c.searched.has(box.id));
  c.kit.give("rifle");
  c.advance(idle, true, false);
  assert.equal(c.kit.current.reserve, 45);
  c.advance(idle, true, true);
  c.advance(idle, true, true);
  assert.equal(c.kit.current.reserve, 75);
  assert.ok(c.searched.has(box.id));
});
test("discoveries and challenge milestones cannot be banked twice via checkpoint or repeated Daily", () => {
  const c = new Campaign();
  c.secrets.add(1);
  c.jobsDone.add(1);
  c.intel.set(1, "Report");
  const before = profile.lifetime["all.field"] ?? 0;
  trackMastery(c);
  trackMastery(decode(encode(c)));
  assert.equal(profile.lifetime["all.field"], before + 75);
  for (const mode of ["Survival", "Daily"]) {
    const r = new Campaign(mode, "Standard", 120260103);
    r.wave = 6;
    trackMastery(r);
    trackMastery(r);
  }
  assert.equal(profile.lifetime["all.field"], before + 200);
});
