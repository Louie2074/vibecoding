import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { encode, decode, loadRun, storeRun, clearRun } from "../src/checkpoints.ts";
const input = { forward: 0, strafe: 0, turn: 0 };
test("restoration preserves the live kit link, collections, resources, and deterministic combat", () => {
  const c = new Campaign("Campaign", "Standard", 42, true);
  c.kit.give("rifle");
  c.kit.perks.add("focus");
  c.ranks.set("rifle", 1);
  c.searched.add("cache");
  c.bloodPoints = 95;
  for (let i = 0; i < 150; i++) c.advance(input);
  c.fire();
  c.reload();
  c.shopping = c.paused = true;
  const saved = encode(c);
  const r = decode(saved);
  assert.ok(!r.frozen);
  assert.equal(r.kit.player, r.graham);
  assert.equal(r.kit.weapons.get("pistol").reserve, Infinity);
  assert.equal(encode(r), saved);
  c.paused = c.shopping = false;
  for (let i = 0; i < 125; i++) {
    c.advance(input);
    r.advance(input);
  }
  assert.equal(encode(r), encode(c));
});
test("autosave and chapter archive remain separate from retry and non-campaign modes", () => {
  const memory = new Map();
  globalThis.localStorage = {
    getItem: (k) => memory.get(k),
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  };
  const c = new Campaign();
  assert.ok(storeRun(c, true, true));
  c.bloodPoints = 30;
  storeRun(c);
  assert.equal(loadRun().bloodPoints, 30);
  assert.equal(loadRun("retry").bloodPoints, 0);
  assert.equal(storeRun(new Campaign("Daily")), false);
  clearRun();
  assert.equal(loadRun(), undefined);
  assert.equal(loadRun("chapter-1").wave, 1);
  delete globalThis.localStorage;
  assert.equal(storeRun(c), false);
});
test("broken, invalid and incompatible snapshots fail safely", () => {
  const data = JSON.parse(encode(new Campaign()));
  for (const raw of [
    "{",
    "{}",
    JSON.stringify({ ...data, version: 8 }),
    JSON.stringify({ ...data, kit: { weapons: [] } }),
    JSON.stringify({ ...data, state: { ...data.state, wave: 99 } }),
  ])
    assert.equal(decode(raw), undefined);
});
test("Dredger and Mimic attacks resume during windup and can be dodged", () => {
  for (const wave of [3, 4]) {
    const c = new Campaign("Campaign", "Standard", 42);
    c.wave = wave;
    c.task = 3;
    c.startBossFight();
    Object.assign(c.graham, { x: 8.5, y: 25.5 });
    const z = c.zombies.get(c.guardian.id);
    Object.assign(z, { x: 12.5, y: 25.5, nextAttackAt: 0 });
    c.advance(input);
    assert.ok(z.action);
    const hit = decode(encode(c)),
      dodge = decode(encode(c));
    dodge.graham.y += 2;
    for (let j = 0; j < 75; j++) {
      hit.advance(input);
      dodge.advance(input);
    }
    assert.ok(hit.kit.armor < 25);
    assert.equal(dodge.kit.armor, 25);
    if (wave === 3) assert.ok(hit.graham.x > 10);
  }
});
test("shop equipment, career stats and chapter state round trip without duplicate purchases", () => {
  const c = new Campaign();
  Object.assign(c.graham, { x: 12.5, y: 29.5, health: 10 });
  c.interaction.perform();
  c.bloodPoints = 200;
  c.mastery.pistol = 3;
  for (const item of ["barrel", "magwell", "plates", "trauma"]) assert.ok(c.buy(item));
  assert.equal(c.bloodPoints, 0);
  const r = decode(encode(c));
  assert.equal(r.mastery.pistol, 3);
  assert.equal(r.graham.health, 40);
  assert.equal(r.kit.armor, 25);
  assert.ok(r.kit.barrels.has("pistol"));
  assert.ok(r.kit.loaders.has("pistol"));
  r.shopping = true;
  r.bloodPoints = 100;
  assert.equal(r.buy("barrel"), false);
});
import { play } from "./routes.mjs";
test("campaign extracts identically through reloads every two seconds and all perk choices", () => {
  const result = play("Campaign", "Standard", 42, "rifle", 300, true, true);
  assert.equal(result.stage, "cleared");
  assert.deepEqual(result, play("Campaign", "Standard", 42, "rifle", 300, false, true));
});

test("older 100 HP checkpoints keep progress and clamp only excess health", () => {
  const c = new Campaign();
  c.bloodPoints = 72;
  const saved = JSON.parse(encode(c));
  saved.state.locker = true;
  for (const health of [1, 39, 50, 73, 100]) {
    saved.state.graham.health = health;
    const r = decode(JSON.stringify(saved));
    assert.equal(r.graham.health, Math.min(50, health));
    assert.equal(r.bloodPoints, 72);
  }
  saved.state.graham.health = 101;
  assert.equal(decode(JSON.stringify(saved)), undefined);
});
