import { venues, boxes } from "../../shared/interiors.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALLIES, Campaign } from "../src/Campaign.ts";
import { HORDE_SIZE, MEGHAN } from "../../shared/campaign.ts";
import { CITY_MAP, ZOMBIE_GATES, hasLineOfSight, tileAt } from "../../shared/cityMap.ts";
import { WEAPONS } from "../../shared/weapons.ts";
import { EPSTEIN } from "../../shared/enemies.ts";

const idle = { forward: 0, strafe: 0, turn: 0 };
const tick = (run, frames) => {
  for (let i = 0; i < frames; i++) run.advance(idle);
};
const approach = (run, { x, y }) => Object.assign(run.graham, { x: x - 0.6, y });

test("the expanded city keeps mission points and zombie gates on open streets", () => {
  assert.ok(CITY_MAP[0].length >= 56);
  assert.ok(CITY_MAP.length >= 48);
  for (const point of [
    ...Object.values(ALLIES),
    MEGHAN,
    { x: 2.5, y: 7.5 },
    { x: 16.5, y: 12.5 },
    { x: 34.5, y: 25.5 },
    { x: 25.5, y: 25.5 },
  ]) {
    assert.equal(tileAt(point.x, point.y), "0");
  }
  for (const gate of ZOMBIE_GATES) {
    assert.notEqual(tileAt(gate.x, gate.y), "0");
    assert.equal(tileAt(gate.x + gate.dx, gate.y + gate.dy), "0");
  }
});

test("Graham uses ally support, clears the streets, rescues Meghan, and extracts with Aiden", () => {
  const run = new Campaign("Campaign", "Story", 42);
  assert.match(run.dispatch, /Sam Elstad/);
  assert.equal(run.interaction, undefined);
  for (const ally of Object.values(ALLIES)) assert.equal(tileAt(ally.x, ally.y), "0");

  approach(run, ALLIES.ben);
  assert.equal(run.interaction.label, "Talk to Ben");
  run.interaction.perform();
  assert.deepEqual(run.graham.weapons, ["pistol"]);
  assert.equal(run.kit.armor, 15);
  assert.equal(run.interaction, undefined);

  assert.equal(run.activeAlly("doug"), false);
  assert.equal(run.activeAlly("louis"), false);
  assert.equal(run.activeAlly("aiden"), false);
  approach(run, MEGHAN);
  assert.notEqual(run.interaction?.label, "Rescue Meghan");
  Object.assign(run.graham, { x: 2.5, y: 7.5 });
  approach(run, run.mission);
  run.interaction.perform();
  for (let i = 0; i < 60 * 240 && (run.stage === "horde" || (run.level < 5 && run.stage === "boss")); i++) {
    if (run.offers.length) {
      run.choose();
      assert.ok(!run.activeAlly("ben"));
      if (run.level === 2) {
        assert.equal(run.graham.y, 29.5);
        approach(run, ALLIES.doug);
        run.graham.health = 100;
        run.interaction.perform();
        run.graham.health = 30;
        run.interaction.perform();
        assert.equal(run.graham.health, 80);
        assert.notEqual(run.interaction?.label, "Talk to Doug");
        approach(run, run.mission);
      } else if (run.level === 4) {
        approach(run, ALLIES.louis);
        run.interaction.perform();
        assert.ok(run.meghanLocated && run.graham.suited);
      }
    }
    if (run.level >= 3 && run.mission) {
      approach(run, run.mission);
      run.interaction.perform();
    }
    run.graham.health = 100;
    run.advance(idle);
    const target = [...run.zombies.values()]
      .filter((zombie) => hasLineOfSight(run.graham, zombie, run.world.grid))
      .sort((a, b) => distance(a) - distance(b))[0];
    if (target && distance(target) < 8.9) shootAt(target);
  }
  assert.equal(run.undeadRemaining, 0);
  assert.equal(run.graham.kills, HORDE_SIZE + 4 + 12);
  assert.equal(run.stage, "boss");
  assert.match(run.dispatch, /Sam Elstad.*Epstein/);
  for (let i = 0; i < 60 * 90 && run.stage === "boss"; i++) {
    if (run.level >= 3 && run.mission) {
      approach(run, run.mission);
      run.interaction.perform();
    }
    run.graham.health = 100;
    run.advance(idle);
    const boss = run.zombies.get(EPSTEIN.id);
    if (boss && distance(boss) < 8.9 && hasLineOfSight(run.graham, boss, run.world.grid)) shootAt(boss);
  }
  assert.equal(run.stage, "rescue");
  assert.equal(run.stats.base, (HORDE_SIZE + 12) * 10 + 200 + EPSTEIN.points);

  approach(run, ALLIES.aiden);
  assert.equal(run.interaction, undefined);
  approach(run, MEGHAN);
  assert.equal(run.interaction.label, "Rescue Meghan");
  run.interaction.perform();
  assert.equal(run.stage, "extract");
  approach(run, ALLIES.aiden);
  assert.equal(run.interaction.label, "Leave with Aiden");
  run.interaction.perform();
  assert.equal(run.stage, "cleared");
  assert.equal(run.fire(), undefined);

  function distance({ x, y }) {
    return Math.hypot(x - run.graham.x, y - run.graham.y);
  }
  function shootAt({ x, y }) {
    run.graham.angle = Math.atan2(y - run.graham.y, x - run.graham.x);
    run.fire();
  }
});

test("movement, loss, and a fresh campaign are local to Graham", () => {
  const run = new Campaign("Campaign", "Story", 42);
  for (let i = 0; i < 60; i++) run.advance({ ...idle, forward: 1, jump: i === 0 });
  assert.ok(run.graham.x > 4);
  assert.equal(run.graham.airTime, 0);
  run.graham.health = 5;
  run.zombies.set("test-zombie", { x: run.graham.x + 0.5, y: run.graham.y, health: 2, nextAttackAt: 0 });
  tick(run, 1);
  assert.equal(run.graham.health, 5);
  assert.ok(run.threat);
  tick(run, 45);
  assert.equal(run.stage, "overrun");
  const retry = new Campaign();
  assert.equal(retry.graham.health, 100);
  assert.equal(retry.graham.weaponType, "pistol");
  assert.deepEqual(retry.graham.weapons, ["pistol"]);
  assert.equal(retry.undeadRemaining, HORDE_SIZE);
  assert.equal(retry.zombies.size, 0);
});

test("shots follow vertical aim", () => {
  const run = new Campaign("Campaign", "Story", 42);
  const zombie = { x: 6.5, y: 7.5, health: 2, nextAttackAt: 0 };
  run.zombies.set("test-zombie", zombie);
  run.graham.pitch = 0.3;
  assert.equal(run.fire().hit, false);
  tick(run, 16);
  run.graham.pitch = -0.42;
  assert.equal(run.fire().hit, false);
  tick(run, 16);
  run.graham.pitch = -0.12;
  assert.equal(run.fire().hit, true);
  assert.equal(zombie.health, 1);
});

test("shots hit the body when the aim is off the chest center", () => {
  const run = new Campaign("Campaign", "Story", 42);
  const zombie = { x: 6.5, y: 7.5, health: 2, nextAttackAt: 0 };
  run.zombies.set("test-zombie", zombie);
  run.graham.angle = 0.16;
  assert.equal(run.fire().hit, true);
  assert.equal(zombie.health, 1);
});

test("Siren locks its aim before firing a three-shot salvo", () => {
  assert.ok(EPSTEIN.health >= 36);
  const run = new Campaign("Campaign", "Story", 42);
  run.stage = "boss";
  run.zombies.set(EPSTEIN.id, { x: 8.5, y: 7.5, health: EPSTEIN.health, nextAttackAt: 0 });
  tick(run, 1);
  assert.equal(run.projectiles.length, 0);
  tick(run, 39);
  assert.equal(run.projectiles.length, 3);
  const start = { ...run.projectiles[0] };
  tick(run, 8);
  assert.ok(run.projectiles[0].x < start.x);
  for (let i = 0; i < 90 && run.graham.health === 100; i++) run.advance(idle);
  assert.ok(run.graham.health < 100);
  assert.equal(run.stage, "boss");
});

test("Siren projectiles stop on walls and miss Graham if he steps aside", () => {
  const blocked = new Campaign();
  blocked.stage = "boss";
  blocked.graham.x = 8.5;
  blocked.graham.y = 12.5;
  blocked.zombies.set(EPSTEIN.id, { x: 12.5, y: 7.5, health: EPSTEIN.health, nextAttackAt: 0 });
  assert.equal(hasLineOfSight(blocked.graham, blocked.zombies.get(EPSTEIN.id)), false);
  tick(blocked, 40);
  assert.equal(blocked.projectiles.length, 0);
  assert.equal(blocked.graham.health, 100);

  const dodged = new Campaign();
  dodged.stage = "boss";
  dodged.zombies.set(EPSTEIN.id, { x: 8.5, y: 7.5, health: EPSTEIN.health, nextAttackAt: 0 });
  tick(dodged, 1);
  dodged.graham.y = 8.4;
  tick(dodged, 120);
  assert.equal(dodged.graham.health, 100);
});

test("Louis grants flight and the Blood Shop sells the palm beam", () => {
  const run = new Campaign("Campaign", "Story", 42);
  for (let i = 0; i < 30; i++) run.advance({ ...idle, thrust: true });
  assert.equal(run.graham.suited, false);
  assert.equal(run.graham.altitude, 0);

  run.wave = 4;
  approach(run, ALLIES.louis);
  run.interaction.perform();
  assert.equal(run.graham.suited, true);
  assert.equal(run.graham.weaponType, "pistol");
  Object.assign(run.graham, { x: 12.5, y: 29.5 });
  run.bloodPoints = 100;
  run.interaction.perform();
  assert.ok(run.buy("laser"));
  run.shopping = false;
  approach(run, ALLIES.louis);
  assert.equal(run.graham.weaponType, "laser");
  assert.equal(run.meghanLocated, true);
  tick(run, 13);

  for (let i = 0; i < 40; i++) run.advance({ ...idle, thrust: true });
  assert.ok(run.graham.altitude > 2);
  const peak = run.graham.altitude;
  for (let i = 0; i < 80; i++) run.advance(idle);
  assert.equal(run.graham.altitude, 0);
  assert.ok(peak <= 6.4);

  Object.assign(run.graham, { x: 2.5, y: 1.5, angle: 0, pitch: 0, altitude: 0 });
  const far = { x: 13.5, y: 1.5, health: 3, nextAttackAt: 99 };
  run.zombies.set("laser-target", far);
  assert.equal(hasLineOfSight(run.graham, far), true);
  assert.equal(run.fire().hit, true);
  assert.equal(far.health, 3 - WEAPONS.laser.damage);
  assert.equal(run.fire(), undefined);
  tick(run, 4);
  assert.equal(run.fire().hit, true);
  assert.ok(far.health < 3 - WEAPONS.laser.damage);

  const retry = new Campaign();
  assert.equal(retry.graham.suited, false);
  assert.equal(retry.graham.altitude, 0);
  assert.equal(retry.graham.weaponType, "pistol");
});

test("flying avoids melee but a hovering pilot can be shot from the ground", () => {
  const run = new Campaign("Campaign", "Story", 42);
  run.wave = 4;
  approach(run, ALLIES.louis);
  run.interaction.perform();
  tick(run, 13);
  for (let i = 0; i < 40; i++) run.advance({ ...idle, thrust: true });
  assert.ok(run.graham.altitude > 1.05);
  run.zombies.set("ground-zombie", {
    x: run.graham.x + 0.5,
    y: run.graham.y,
    health: 2,
    nextAttackAt: 0,
  });
  for (let i = 0; i < 90; i++) run.advance({ ...idle, thrust: true });
  assert.ok(run.graham.altitude > 1.05);
  assert.equal(run.graham.health, 90);
  assert.match(run.lastHit, /PROJECTILE/);

  run.graham.altitude = 0;
  tick(run, 150);
  assert.ok(run.graham.health < 90);
});

test("Graham can buy a lightsaber and melee nearby enemies", () => {
  const run = new Campaign("Campaign", "Story", 42);
  Object.assign(run.graham, { x: 12.5, y: 29.5 });
  run.wave = 2;
  run.bloodPoints = 80;
  run.interaction.perform();
  assert.ok(run.buy("lightsaber"));
  run.shopping = false;
  Object.assign(run.graham, { x: 2.5, y: 7.5 });
  assert.deepEqual(run.graham.weapons, ["pistol", "lightsaber"]);
  tick(run, 13); // Draw the newly equipped weapon.

  const near = { x: run.graham.x + 1.6, y: run.graham.y, health: 2, nextAttackAt: 0 };
  run.zombies.set("near-zombie", near);
  run.graham.angle = 0;
  assert.equal(run.fire().hit, true);
  assert.equal(near.health, 2 - WEAPONS.lightsaber.damage);

  tick(run, 30);
  const far = { x: run.graham.x + 6, y: run.graham.y, health: 2, nextAttackAt: 0 };
  run.zombies.set("far-zombie", far);
  run.graham.angle = 0;
  assert.equal(run.fire().hit, false);
  assert.equal(far.health, 2);
});

test("Graham switches carried weapons without creating pickups", () => {
  const run = new Campaign("Campaign", "Standard", 42, true);
  Object.assign(run.graham, { x: 12.5, y: 29.5 });
  run.bloodPoints = 100;
  run.interaction.perform();
  assert.ok(run.buy("smg"));
  run.shopping = false;
  run.switchWeapon();
  assert.equal(run.graham.weaponType, "pistol");
  run.switchWeapon(-1);
  assert.equal(run.graham.weaponType, "smg");
  assert.ok(!("weaponPickups" in run));
});

test("shots hit the head and miss well beside the body", () => {
  const run = new Campaign("Campaign", "Story", 42);
  const zombie = { x: 6.5, y: 7.5, health: 3, nextAttackAt: 0 };
  run.zombies.set("test-zombie", zombie);
  run.graham.pitch = 0.08;
  assert.equal(run.fire().hit, true);
  assert.equal(zombie.health, 1);
  tick(run, 16);
  run.graham.pitch = 0;
  run.graham.angle = 0.28;
  assert.equal(run.fire().hit, false);
  assert.equal(zombie.health, 1);
});

test("every supply room has two clear entrances and a solid east wall", () => {
  for (const v of venues) {
    const center = { x: v.x + 2.5, y: v.y + 2.5 };
    for (const b of v.boxes) assert.equal(tileAt(b.x, b.y), "0", b.id);
    for (const door of [
      { x: v.x - 0.5, y: center.y },
      { x: center.x, y: v.y - 0.5 },
    ])
      assert.ok(hasLineOfSight(center, door), v.name);
    assert.ok(!hasLineOfSight(center, { x: v.right + 0.5, y: center.y }));
  }
});
test("supplies persist when full, cannot be farmed and reset per run", () => {
  for (const box of boxes) {
    const run = new Campaign();
    Object.assign(run.graham, { x: box.x, y: box.y });
    if (box.item === "pass") {
      run.interaction.perform();
      assert.equal(run.room.name, box.id.startsWith("METRO N") ? "METRO S" : "METRO N");
      assert.equal(run.interaction, undefined);
      continue;
    }
    if (box.item === "med") {
      run.interaction.perform();
      assert.equal(run.searched.size, 0);
      run.graham.health = 32;
    }
    if (box.item === "ammo") run.kit.give("smg");
    const action = run.interaction;
    action.perform();
    assert.ok(run.searched.has(box.id), box.id);
    action.perform();
    if (run.room.name === "SAFEHOUSE") assert.equal(run.interaction.label, "Open Blood Shop");
    else assert.equal(run.interaction, undefined);
    if (box.item === "med") assert.equal(run.graham.health, 82);
    if (box.item === "shock") assert.equal(run.shock, 12);
    if (box.item === "stim") assert.equal(run.boost, 25);
  }
});
function encounter() {
  const run = new Campaign("Campaign", "Standard", 42);
  run.graham.angle = 0;
  run.zombies.set("zombie-99", { x: run.graham.x + 0.9, y: run.graham.y, health: 4, nextAttackAt: 0 });
  tick(run, 1);
  assert.equal(run.threat.hint, "SHOVE");
  return run;
}
test("a timed shove interrupts, stuns and recovers faster", () => {
  const run = encounter();
  tick(run, 23);
  assert.ok(run.threat.counter);
  assert.ok(run.shove());
  assert.equal(run.threat, undefined);
  assert.ok(!run.shove());
  assert.ok(run.events.includes("counter"));
  tick(run, 45);
  assert.equal(run.pushWait, 0);
  assert.equal(run.graham.health, 100);
  assert.ok(run.zombies.get("zombie-99").rest > run.clock);
});
test("swipes lock direction and damage feedback distinguishes armor", () => {
  const run = encounter();
  run.graham.x += 1.6;
  tick(run, 35);
  assert.equal(run.feedbackText, "DODGED");
  assert.equal(run.graham.health, 100);
  const armored = encounter();
  armored.kit.armor = 25;
  tick(armored, 35);
  assert.match(armored.damageCue.label, /ARMOR/);
  assert.equal(armored.graham.health, 100);
});
test("a walker follows the player through the police entrance", () => {
  const run = new Campaign("Campaign", "Story", 42);
  Object.assign(run.graham, { x: 12.5, y: 12.5 });
  const walker = { x: 8.5, y: 12.5, health: 3, nextAttackAt: 0 };
  run.zombies.set("zombie-99", walker);
  tick(run, 190);
  assert.ok(walker.x > 11);
  assert.ok(walker.action?.swipe);
});
test("a charged shot interrupts a winding-up brute", () => {
  const run = new Campaign("Campaign", "Standard", 42);
  const brute = { kind: "brute", x: run.graham.x + 1.6, y: run.graham.y, health: 9, nextAttackAt: 0 };
  run.zombies.set("zombie-99", brute);
  tick(run, 1);
  assert.ok(brute.action);
  run.shock = 1;
  assert.ok(run.fire().hit);
  assert.equal(run.shock, 0);
  assert.equal(brute.action, undefined);
  assert.equal(run.feedbackText, "INTERRUPTED");
});
