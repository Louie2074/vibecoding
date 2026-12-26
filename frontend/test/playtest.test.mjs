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
    assert.equal(c.undeadRemaining, c.rules.groups.slice(i).reduce((a, b) => a + b));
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
