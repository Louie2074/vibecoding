import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { districts } from "../src/rules.ts";
import { islandIndex, arenas } from "../../shared/worlds.ts";
import { storeRun } from "../src/checkpoints.ts";
import { profile, record, trackMastery } from "../src/profile.ts";

test("playtests start on every chapter with spendable BP and never save results", () => {
  const before = JSON.stringify(profile);
  for (const [i, district] of districts.entries()) {
    const c = Campaign.playtest("Campaign", i + 1, "Standard");
    assert.equal(c.world, arenas[i]);
    assert.equal(c.graham.x, district.x);
    assert.equal(c.graham.y, district.y);
    assert.equal(
      c.undeadRemaining,
      c.rules.groups.slice(i).reduce((a, b) => a + b),
    );
    assert.equal(c.bloodPoints, 1000);
    Object.assign(c.graham, { x: 12.5, y: 29.5 });
    c.interaction.perform();
    assert.ok(c.buy("rifle"));
    assert.ok(c.bloodPoints < 1000);
    assert.equal(storeRun(c, true, true), false);
    c.mastery.rifle = 40;
    c.stage = "cleared";
    assert.deepEqual(trackMastery(c), []);
    assert.match(record(c), /Playtest/);
    const retry = c.retryPlaytest();
    assert.equal(retry.bloodPoints, 1000);
    assert.equal(retry.wave, i + 1);
  }
  assert.equal(JSON.stringify(profile), before);
  assert.equal(new Campaign().bloodPoints, 0);
});

test("practice waves use real arena quotas and restart on the selected wave", () => {
  for (const [index, arena] of arenas.entries()) {
    const c = Campaign.playtest("Survival", 21, "Standard", index);
    assert.equal(c.world, arena);
    assert.equal(c.island, index === islandIndex);
    assert.equal(c.undeadRemaining, 46);
    c.wave++;
    const retry = c.retryPlaytest();
    assert.equal(retry.wave, 21);
    assert.equal(retry.world, arena);
    assert.equal(retry.bloodPoints, 1000);
  }
  const daily = Campaign.playtest("Daily", 8, "Nightmare");
  assert.equal(daily.difficulty, "Standard");
  assert.equal(daily.world, new Campaign("Daily").world);
  for (const n of [0, -1, 1.5, Infinity, NaN, 6])
    assert.throws(() => Campaign.playtest("Campaign", n, "Standard"), RangeError);
});

const fight = (floor) =>
  Campaign.playtest("Campaign", floor, "Standard", 0, false, 42, {
    boss: true,
    armor: 50,
    suit: true,
    perks: ["stock"],
    weapons: [
      { name: "rifle", rank: 3, loader: true, barrel: true, mod: "piercer" },
      { name: "laser", rank: 2, mod: "coolant" },
    ],
  });

test("direct fights and retries restore both upgraded weapons in sight of each guardian", async () => {
  const { hasLineOfSight } = await import("../../shared/cityMap.ts");
  for (let floor = 1; floor <= 5; floor++) {
    const run = fight(floor);
    for (const c of [run, run.retryPlaytest()]) {
      assert.equal(c.stage, "boss");
      assert.equal(c.zombies.size, 1);
      assert.ok(hasLineOfSight(c.graham, c.zombies.get(c.guardian.id), c.world.grid));
      assert.equal(c.graham.weaponType, "rifle");
      assert.deepEqual(c.graham.weapons, ["rifle", "laser"]);
      assert.equal(c.ranks.get("rifle"), 3);
      assert.equal(c.mods.get("laser"), "coolant");
      assert.ok(c.kit.loaders.has("rifle") && c.kit.barrels.has("rifle"));
      assert.ok(c.graham.suited && c.kit.perks.has("stock"));
      assert.equal(c.kit.armor, 50);
      assert.equal(c.bloodPoints, 1000);
    }
  }
});

test("Bloom alternates acid with stingers and opens a center lane on the second fan", () => {
  const c = fight(2),
    z = c.zombies.get(c.guardian.id);
  for (const count of [0, 7, 0, 8]) {
    c.elapsed += 4;
    if (count === 8) z.health = 5;
    c.special(z, z.kind, true);
    c.elapsed += 1;
    c.special(z, z.kind, true);
    const needles = c.projectiles.splice(0).filter((p) => p.stinger);
    assert.equal(needles.length, count);
    if (count === 8) assert.ok(needles.every((p) => Math.abs(p.dy) > 0.1));
  }
});

test("Siren overload combines all four guardians with its original weapons", () => {
  const c = fight(5),
    z = c.zombies.get(c.guardian.id);
  z.health = 8;
  for (const attack of ["pulse", "lunge", "stingers", "hook", "ram", "salvo"]) {
    c.elapsed += 4;
    c.sirenAttack(z, true, 6);
    assert.equal(z.action.attack, attack);
    c.elapsed += 1;
    c.sirenAttack(z, true, 6);
    if (z.action) {
      c.elapsed += 1;
      c.sirenAttack(z, true, 6);
    }
  }
  assert.ok(c.projectiles.some((p) => p.stinger));
});
