import { test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "../src/Campaign.ts";
import { encode, decode } from "../src/checkpoints.ts";
import { WEAPONS } from "../../shared/weapons.ts";
import { play } from "./routes.mjs";

const idle = { forward: 0, strafe: 0, turn: 0 };
const jump = { ...idle, jump: true };
function tick(c, n) {
  for (let i = 0; i < n; i++) c.advance(idle);
}

test("sprint leap carries momentum, then a second tap redirects once with stamina", () => {
  const c = new Campaign();
  c.advance({ ...jump, sprint: true, forward: 1 });
  tick(c, 17);
  assert.ok(c.graham.x > 3.7 && c.canDash);
  c.advance({ ...jump, strafe: 1 });
  const restored = decode(encode(c));
  tick(c, 10);
  tick(restored, 10);
  assert.equal(encode(c), encode(restored));
  assert.ok(c.graham.y > 9.5 && c.kit.stamina < 3.1);
  assert.ok(!c.canDash);
  const x = c.graham.x;
  c.advance(jump);
  assert.equal(c.graham.x, x);
});

test("dash respects solid walls, pause, flight, held jump and exhaustion", () => {
  const c = new Campaign();
  c.graham.suited = true;
  c.graham.angle = -Math.PI / 2;
  for (let i = 0; i < 10; i++) c.advance(jump);
  assert.equal(c.kit.stamina, 4);
  c.kit.stamina = 0;
  c.advance(idle);
  assert.ok(!c.canDash);
  c.kit.stamina = 4;
  c.advance(jump);
  const y = c.graham.y;
  c.paused = true;
  tick(c, 20);
  assert.equal(c.graham.y, y);
  c.paused = false;
  tick(c, 20);
  assert.ok(c.graham.y >= 6.18 && c.graham.y < 6.5);
});

test("legacy saves default to no burst and invalid dash vectors cannot bypass collision", () => {
  const save = JSON.parse(encode(new Campaign()));
  for (const key of ["burstTicks", "burstX", "burstY", "dashAt", "jumpHeld"]) delete save.state[key];
  assert.ok(decode(JSON.stringify(save)));
  save.state.burstX = 5;
  assert.equal(decode(JSON.stringify(save)), undefined);
});

test("spawn toughness scales for regulars and bosses, including Daily", () => {
  for (const [mode, difficulty, hp] of [
    ["Campaign", "Story", 2],
    ["Campaign", "Standard", 2.5],
    ["Campaign", "Nightmare", 2.8],
    ["Daily", "Standard", 2.5],
  ]) {
    const c = new Campaign(mode, difficulty, 42);
    c.spawn("walker");
    assert.equal([...c.zombies.values()][0].health, hp);
    c.startBossFight();
    assert.equal(c.zombies.get(c.guardian.id).health, Math.round(((c.endless ? 48 : 16) * hp) / 2));
  }
  assert.equal(WEAPONS.rifle.damage, 1.6);
  assert.equal(WEAPONS.laser.damage, 0.4);
});

test("a stationary body-shot route can lose while precise fire still extracts", () => {
  assert.equal(play("Campaign", "Standard", 42, "pistol").stage, "overrun");
  assert.equal(play("Campaign", "Standard", 42, "pistol", 300, false, true).stage, "cleared");
});
