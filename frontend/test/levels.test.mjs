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
  assert.equal(c.bloodPoints, 35);
  assert.equal(c.bloodDrops.length, 0);
  assert.equal(c.level, 2);
  assert.equal(c.graham.y, 29.5);
  assert.deepEqual(present(), ["doug"]);
  c.wave = 3;
  assert.deepEqual(present(), ["louis"]);
  c.stage = "rescue";
  assert.deepEqual(present(), []);
  c.stage = "extract";
  assert.deepEqual(present(), ["aiden"]);
});
