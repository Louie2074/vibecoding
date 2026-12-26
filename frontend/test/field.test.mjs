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
const idle={forward:0,strafe:0,turn:0};
function tick(c,n) {for(let i=0;i<n;i++) c.advance(idle)}
function duel(kind,x=3.4) {
 const c=new Campaign("Campaign","Standard",42);
 c.nextSpawnAt=999;
 const z={kind,x,y:7.5,health:4,nextAttackAt:0};
 c.zombies.set("zombie-1",z);
 return {c,z};
}
test("a leech latches, survives a checkpoint and can be shaken off in any direction",()=>{
 const {c,z}=duel("leech");
 tick(c,38);
 assert.ok(z.latched && c.events.includes("leech"));
 const r=decode(encode(c));
 r.graham.angle=Math.PI;
 assert.ok(r.shove());
 assert.equal(r.zombies.get("zombie-1").latched,undefined);
 tick(r,121);
 assert.equal(r.graham.health,100);
 tick(c,121);
 assert.ok(c.graham.health<100);
});
test("crawler windup and stalker lateral approach lead to avoidable attacks",()=>{
 for(const kind of ["crawler","stalker"]) {
  const {c,z}=duel(kind,6.5);
  tick(c,20);
  if(kind==="stalker") assert.notEqual(z.y,7.5);
  for(let i=0;i<400&&!z.action;i++)tick(c,1);
  assert.ok(z.action?.swipe && c.events.includes(kind));
  c.graham.x=1.3;
  tick(c,35);
  assert.equal(c.graham.health,100);
 }
});
test("armor breaks after four pistol body impacts, opening full damage",()=>{
 const {c,z}=duel("plated",5.5);
 for(let i=0;i<4;i++){c.fire();tick(c,15)}
 assert.equal(z.health,2);
 assert.ok(z.broken);
 c.fire();
 assert.equal(z.health,1);
});
test("assist cannot see behind walls, lock through the shop or force headshots",()=>{
 const {c,z}=duel("walker",5);
 c.graham.angle=.12;
 assert.ok(Math.abs(c.aimTarget()+.12)<.0001);
 assert.equal(c.graham.pitch,0);
 z.x=-1;c.graham.angle=Math.PI;
 assert.equal(c.aimTarget(),undefined);
 Object.assign(c.graham,{x:12.5,y:29.5,angle:0});
 Object.assign(z,{x:13.5,y:29.5});
 assert.equal(c.aimTarget(),undefined);
});
test("shop mod conflicts, reload opt-out, ammo, cooling and save migration",()=>{
 const c=new Campaign("Campaign","Standard",42,false,3);
 Object.assign(c.graham,{x:12.5,y:29.5});
 c.bloodPoints=900;
 c.interaction.perform();
 assert.ok(c.buy("rifle")&&c.buy("piercer")&&c.buy("refill"));
 assert.equal(c.kit.current.reserve,60);
 assert.equal(c.bloodPoints,785);
 assert.ok(!c.buy("suppressor")&&!c.buy("piercer"));
 assert.ok(c.buy("laser")&&c.buy("coolant"));
 assert.ok(!c.buy("piercer"));
 const r=decode(encode(c));
 assert.deepEqual(r.mods,c.mods);
 r.graham.x=8.5;
 tick(r,20);
 for(let i=0;i<40;i++){r.fire();tick(r,3)}
 assert.ok(r.venting);
 tick(r,91);
 assert.ok(!r.venting);
 r.kit.select("pistol");
 r.kit.current.mag=0;
 r.advance(idle,false);
 assert.equal(r.kit.reloadTime,0);
 r.advance(idle,true);
 assert.ok(r.kit.reloadTime);
 const old=JSON.parse(encode(c));
 for(const key of ["guardiansDown","arena","noiseUntil","noiseRadius","mods","tracking","escapeAt"]) delete old.state[key];
 assert.equal(decode(JSON.stringify(old)).mods.size,0);
 old.state.mods=[["pistol","coolant"]];
 assert.equal(decode(JSON.stringify(old)),undefined);
});
test("extraction timeout pauses, survives saves and duplicate interactions never award twice",()=>{
 const c = new Campaign();
 c.wave=5;c.stage="extract";c.escapeAt=1;
 Object.assign(c.graham,{x:16.5,y:34.5});
 const r=decode(encode(c));
 r.paused=true;tick(r,120);
 assert.equal(r.clock,0);
 r.paused=false;tick(r,61);
 assert.equal(r.stage,"overrun");
 const action=c.interaction;
 action.perform();
 const score=c.graham.points;
 action.perform();
 assert.equal(c.stage,"cleared");
 assert.equal(c.graham.points,score);
});
