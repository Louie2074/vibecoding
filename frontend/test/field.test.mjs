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
  for (let i=0;i<5;i++) {
    const daily = new Campaign("Daily", "Standard", 120260101+i);
    seen.add(daily.world.name);
    const c = new Campaign("Survival","Standard",12,false,1,i);
    assert.equal(c.mapIndex,i);
    const distances = distancesFrom(c.graham,c.world.grid);
    for (const dest of [...Object.values(c.allies),...Object.values(sites),{x:12.5,y:29.5}])
      assert.ok(distances[cityCell(dest)] >= 0, c.world.name + JSON.stringify(dest));
    Object.assign(c.graham,{x:12.5,y:29.5});
    assert.ok(c.atShop && c.sheltered);
  }
  assert.equal(seen.size,5);
});
test("career logs real damage, not overkill or restored kills", () => {
  const c = new Campaign();
  c.zombies.set("zombie-1",{x:4,y:7.5,kind:"walker",health:.5,nextAttackAt:10});
  logShot(c.fire());
  assert.equal(profile.lifetime["pistol.damage"],50);
  assert.equal(profile.lifetime["all.kills"],1);
  assert.ok(trackMastery(c).includes("First blood"));
  assert.deepEqual(trackMastery(decode(encode(c))),[]);
  assert.equal(profile.lifetime["all.kills"],1);
  assert.deepEqual(readProfile(JSON.stringify({...profile,version:2})).lifetime,profile.lifetime);
  assert.deepEqual(readProfile('{"version":2,"lifetime":{"all.kills":-1}}').lifetime,{});
});
test("distinct badge requirements, full-run records exclude fresh Citadel", () => {
  const c = new Campaign();
  const rows = achievements(c);
  assert.ok(rows.length>=30 && rows.every(r=>!r[2]));
  assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
  c.wave=5;
  c.stage="cleared";
  c.guardiansDown=1;
  record(c);
  assert.equal(profile.lifetime["all.fastest"],undefined);
  assert.ok(!profile.badges.includes("Speedrunner"));
  c.guardiansDown=5;
  record(c);
  assert.ok(profile.badges.includes("Speedrunner"));
});
