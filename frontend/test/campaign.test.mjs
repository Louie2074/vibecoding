import assert from "node:assert/strict";
import { test } from "node:test";
import { ALLIES, Campaign } from "../src/Campaign.ts";
import { HORDE_SIZE, MEGHAN } from "../../shared/campaign.ts";
import { hasLineOfSight, tileAt } from "../../shared/cityMap.ts";
import { EPSTEIN } from "../../shared/enemies.ts";

const idle = { forward: 0, strafe: 0, turn: 0 };
const tick = (run, frames) => {
  for (let i = 0; i < frames; i++) run.advance(idle);
};
const approach = (run, { x, y }) => Object.assign(run.graham, { x: x - 0.6, y });

test("Graham uses ally support, clears the streets, rescues Meghan, and extracts with Aiden", () => {
  const run = new Campaign();
  assert.match(run.dispatch, /Sam Elstad/);
  assert.equal(run.interaction, undefined);
  for (const ally of Object.values(ALLIES)) assert.equal(tileAt(ally.x, ally.y), "0");

  approach(run, ALLIES.ben);
  assert.equal(run.interaction.label, "Talk to Ben");
  run.interaction.perform();
  assert.equal(run.graham.weaponType, "shotgun");
  assert.equal(run.interaction, undefined);

  approach(run, ALLIES.doug);
  run.interaction.perform();
  run.graham.health = 30;
  run.interaction.perform();
  assert.equal(run.graham.health, 80);
  assert.notEqual(run.interaction?.label, "Talk to Doug");

  approach(run, ALLIES.louis);
  run.interaction.perform();
  assert.equal(run.meghanLocated, true);
  approach(run, ALLIES.aiden);
  run.interaction.perform();
  assert.equal(run.stage, "horde");

  approach(run, MEGHAN);
  assert.notEqual(run.interaction?.label, "Rescue Meghan");
  Object.assign(run.graham, { x: 2.5, y: 7.5 });
  // Hold the entry street and turn toward enemies as they round the buildings.
  for (let i = 0; i < 60 * 150 && run.stage === "horde"; i++) {
    run.advance(idle);
    const target = [...run.zombies.values()]
      .filter((zombie) => hasLineOfSight(run.graham, zombie))
      .sort((a, b) => distance(a) - distance(b))[0];
    if (target && distance(target) < 5) shootAt(target);
  }
  assert.equal(run.undeadRemaining, 0);
  assert.equal(run.graham.kills, HORDE_SIZE);
  assert.equal(run.stage, "boss");
  assert.match(run.dispatch, /Sam Elstad.*Epstein/);
  for (let i = 0; i < 60 * 90 && run.stage === "boss"; i++) {
    run.advance(idle);
    const boss = run.zombies.get(EPSTEIN.id);
    if (boss && distance(boss) < 5 && hasLineOfSight(run.graham, boss)) shootAt(boss);
  }
  assert.equal(run.stage, "rescue");
  assert.equal(run.graham.points, HORDE_SIZE * 10 + EPSTEIN.points);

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
  const run = new Campaign();
  for (let i = 0; i < 60; i++) run.advance({ ...idle, forward: 1, jump: i === 0 });
  assert.ok(run.graham.x > 4);
  assert.equal(run.graham.airTime, 0);
  run.graham.health = 5;
  run.zombies.set("test-zombie", { x: run.graham.x + 0.5, y: run.graham.y, health: 2, nextAttackAt: 0 });
  tick(run, 1);
  assert.equal(run.stage, "overrun");
  const retry = new Campaign();
  assert.equal(retry.graham.health, 100);
  assert.equal(retry.graham.weaponType, "pistol");
  assert.equal(retry.undeadRemaining, HORDE_SIZE);
  assert.equal(retry.zombies.size, 0);
});

test("shots follow vertical aim", () => {
  const run = new Campaign();
  const zombie = { x: 6.5, y: 7.5, health: 2, nextAttackAt: 0 };
  run.zombies.set("test-zombie", zombie);
  run.graham.pitch = 0.3;
  assert.equal(run.fire().hit, false);
  tick(run, 16);
  run.graham.pitch = -0.3;
  assert.equal(run.fire().hit, false);
  tick(run, 16);
  run.graham.pitch = 0;
  assert.equal(run.fire().hit, true);
  assert.equal(zombie.health, 1);
});
