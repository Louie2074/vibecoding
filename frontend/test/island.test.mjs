import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { island, islandIndex, shop, worlds } from "../../shared/worlds.ts";
import { cityCell, distancesFrom } from "../src/zombieRoutes.ts";
import { islandIntro, frame } from "../src/scenes/story.ts";
import { dialogueClips } from "../src/scenes/voiceLines.ts";

test("island gates, Blood Shop and allies are reachable from the beach", () => {
  const c = new Campaign("Survival", "Story", 12, false, 1, islandIndex);
  assert.equal(c.world, island);
  const walk = distancesFrom(c.graham, island.grid);
  assert.ok(walk[cityCell({ x: shop.x + 2.5, y: shop.y + 2.5 })] > 0);
  for (const ally of Object.values(c.allies)) assert.ok(walk[cityCell(ally)] > 0, ally.name);
  const chase = distancesFrom(c.graham, island.enemies);
  for (const { x, y, dx, dy } of island.gates)
    assert.ok(chase[cityCell({ x: x + dx, y: y + dy })] > 0, [x, y].join(","));
});

test("bonus waves never offer evacuation or enter Daily rotation", () => {
  assert.ok(!worlds.includes(island));
  const c = new Campaign("Survival", "Story", 4, false, 1, islandIndex);
  for (const wave of [6, 11, 101]) {
    c.wave = wave;
    c.offers = ["medic"];
    assert.equal(c.evacuate(), false);
    assert.equal(c.world, island);
    assert.ok(c.quota > 0);
  }
});

test("both voiced trap reveal shots have room for their full eight-second clips", () => {
  assert.deepEqual(
    islandIntro.shots.flatMap((s) => dialogueClips(s.line)),
    ["paul", "host"],
  );
  assert.equal(frame(islandIntro, 8, false).shot, islandIntro.shots[0]);
  assert.equal(frame(islandIntro, 16.1, true).shot, islandIntro.shots[1]);
  assert.equal(frame(islandIntro, 16.3, false), undefined);
});

import { expression } from "../src/scenes/islandPortrait.ts";
test("Paul closes his lips at the pause and hits each recorded laugh", () => {
  assert.equal(expression(1.9).jaw, 0);
  assert.ok(expression(1.4).width < 0.6);
  for (let beat = 5.4; beat < 8; beat += 0.25)
    assert.ok(expression(beat).jaw > expression(beat + 0.14).jaw);
});

test("Survival pressure keeps climbing across modifier changes and past the old cap", () => {
  for (const arena of [0, islandIndex]) {
    let previous;
    for (let wave = 1; wave <= 50; wave++) {
      const c = new Campaign("Survival", "Standard", 42, false, 1, arena);
      c.wave = wave;
      c.elapsed = 2;
      c.director();
      const delay = c.nextSpawnAt - c.elapsed;
      c.spawn("walker");
      const hp = [...c.zombies.values()].at(-1).health;
      c.graham.health = 1000;
      c.hurt(100, { x: 1, y: 1 });
      assert.equal(c.quota, 4 + 2 * wave);
      assert.equal(c.activeLimit, Math.min(22, 9 + wave));
      if (previous) {
        assert.ok(hp > previous.hp);
        assert.ok(c.pursuitSpeed > previous.speed);
        assert.ok(delay < previous.delay);
        assert.ok(c.graham.health < previous.health);
      }
      previous = { hp, speed: c.pursuitSpeed, delay, health: c.graham.health };
    }
  }
});

test("the island director fills a larger crowd and backfills defeated enemies", () => {
  const c = new Campaign("Survival", "Standard", 42, false, 1, islandIndex);
  c.wave = 20;
  for (let i = 0; i < 35; i++) {
    c.elapsed += 3;
    c.director();
  }
  assert.equal(c.zombies.size, 22);
  c.zombies.delete(c.zombies.keys().next().value);
  c.director();
  assert.equal(c.zombies.size, 22);
});

test("the island host pauses between phrases and laughs on his own recording beats", () => {
  for (const pause of [1.8, 3.12, 4.86]) assert.equal(expression(pause, true).jaw, 0);
  for (const beat of [4.98, 5.24, 5.48, 5.69, 5.91, 6.14, 6.39, 6.69]) {
    assert.ok(expression(beat, true).jaw > expression(beat + 0.115, true).jaw);
  }
  assert.ok(expression(7.28, true).jaw > expression(7.56, true).jaw);
});
