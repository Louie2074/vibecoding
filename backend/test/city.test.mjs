import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { Server } from "@colyseus/core";
import { Client } from "@colyseus/sdk";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { CityRoom } from "../dist/backend/src/rooms/CityRoom.js";
import { CITY_LAYOUT_VERSION, CITY_MAP, hasLineOfSight, moveInCity, tileAt, ZOMBIE_GATES } from "../dist/shared/cityMap.js";
import { chaseWaypoint, distancesFrom } from "../dist/backend/src/rooms/zombieRoutes.js";
import { ZombieState } from "../dist/shared/gameState.js";
import { PAUL, ZOMBIE_POINTS } from "../dist/shared/enemies.js";
import { HORDE_SIZE, MEGHAN } from "../dist/shared/campaign.js";

async function waitFor(predicate, description) {
  const deadline = Date.now() + 5500;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, `Timed out: ${description}`);
    await delay(20);
  }
}

test("city gates open onto navigable streets and routes go around walls", () => {
  assert.equal(CITY_MAP.length, 28);
  assert.ok(CITY_MAP.every(row => row.length === 32));
  for (const { x, y, dx, dy } of ZOMBIE_GATES) {
    assert.notEqual(tileAt(x, y), "0");
    assert.equal(tileAt(x + dx, y + dy), "0");
  }
  const zombie = { x: 2.5, y: 4.5 };
  const target = { x: 7.5, y: 4.5 };
  assert.equal(hasLineOfSight(zombie, target), false);
  const route = distancesFrom(target);
  for (let tick = 0; tick < 500; tick++) {
    const waypoint = chaseWaypoint(zombie, target, route);
    const dx = waypoint.x - zombie.x;
    const dy = waypoint.y - zombie.y;
    const step = Math.min(1, 0.04 / (Math.hypot(dx, dy) || 1));
    moveInCity(zombie, dx * step, dy * step);
    assert.equal(tileAt(zombie.x, zombie.y), "0");
  }
  assert.ok(Math.hypot(zombie.x - target.x, zombie.y - target.y) < 0.1);
});

test("multiplayer campaign shares claims, movement, scores, and Meghan's rescue", async (t) => {
  let city;
  class FixtureRoom extends CityRoom {
    onCreate() {
      super.onCreate();
      city = this;
    }
  }
  const httpServer = createServer();
  const server = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    gracefullyShutdown: false,
  });
  server.define("city", FixtureRoom);
  await server.listen(0, "127.0.0.1");
  t.after(() => server.gracefullyShutdown(false));
  const client = new Client(`http://127.0.0.1:${httpServer.address().port}`);
  const a = await client.joinOrCreate("city");
  const b = await client.joinOrCreate("city");
  t.after(() => Promise.all([a.leave(), b.leave()]));
  assert.equal(a.roomId, b.roomId);
  await waitFor(() => a.state.players.size === 2 && b.state.players.size === 2, "initial state");

  a.send("select-character", { characterIndex: 0 });
  await waitFor(() => b.state.players.get(a.sessionId).characterIndex === 0, "crew claim");
  let rejection;
  b.onMessage("character-rejected", (message) => { rejection = message; });
  b.send("select-character", { characterIndex: 0 });
  await waitFor(() => rejection?.characterIndex === 0, "duplicate claim rejected");
  b.send("select-character", { characterIndex: 1 });
  await waitFor(() => a.state.players.get(b.sessionId).characterIndex === 1, "second claim");
  a.send("start");
  await waitFor(() => a.state.started && b.state.started, "shared start");
  assert.equal(a.state.mapVersion, CITY_LAYOUT_VERSION);
  assert.equal(a.state.undeadRemaining, HORDE_SIZE);

  a.send("input", { forward: 1 });
  await waitFor(() => b.state.players.get(a.sessionId).x > 2.6, "remote movement");
  a.send("input", { forward: 0 });
  const startAngle = a.state.players.get(a.sessionId).angle;
  const turn = { sequence: 1, forward: 0, strafe: 0, turn: 1 };
  a.send("move", [turn, turn, { ...turn, sequence: 2 }]);
  await waitFor(() => b.state.players.get(a.sessionId).inputAck === 2, "movement acknowledgement");
  assert.ok(Math.abs(b.state.players.get(a.sessionId).angle - startAngle - 2 * 2.25 / 60) < 1e-5);
  a.send("move", [{ sequence: 3, forward: 0, strafe: 0, turn: 0, jump: true }]);
  await waitFor(() => b.state.players.get(a.sessionId).airTime > 0.4, "jump is visible to teammate");
  a.send("move", [{ sequence: 4, forward: 0, strafe: 0, turn: 0, jump: true }]);
  await waitFor(() => b.state.players.get(a.sessionId).inputAck === 4, "airborne input acknowledged");
  assert.ok(b.state.players.get(a.sessionId).airTime < 0.63, "no midair second jump");
  await waitFor(() => b.state.players.get(a.sessionId).airTime === 0, "stationary survivor lands");
  const expectGateSpawn = async (index) => {
    const id = `zombie-${index + 1}`;
    await waitFor(() => a.state.zombies.has(id) && b.state.zombies.has(id), `shared spawn ${id}`);
    const zombie = b.state.zombies.get(id);
    const gate = ZOMBIE_GATES[index];
    assert.ok(Math.hypot(zombie.x - (gate.x + 0.5), zombie.y - (gate.y + 0.5)) < 1);
  };
  await expectGateSpawn(0);
  city.state.zombies.clear();
  await waitFor(() => b.state.zombies.size === 0, "empty street");
  assert.equal(b.state.gameOver, false);
  await expectGateSpawn(1);

  for (const pickup of a.state.weaponPickups.values()) {
    assert.equal(tileAt(pickup.x, pickup.y), "0");
  }

  const player = city.state.players.get(a.sessionId);
  const teammate = city.state.players.get(b.sessionId);
  const shots = [];
  a.onMessage("shot", (message) => shots.push(message));
  Object.assign(player, { x: 2.5, y: 2.5, angle: 0 });
  const occludedZombie = new ZombieState();
  Object.assign(occludedZombie, { x: 6.5, y: 2.5, health: 2 });
  assert.equal(hasLineOfSight(player, occludedZombie), false);
  city.state.zombies.clear();
  city.state.zombies.set("occluded", occludedZombie);
  a.send("fire");
  a.send("fire");
  await waitFor(() => shots.length === 1, "blocked shot acknowledged");
  await delay(80);
  assert.deepEqual(shots, [{ hit: false, weaponType: "pistol" }], "cooldown does not acknowledge a second shot");
  assert.equal(occludedZombie.health, 2);

  // Keep the round active while testing each weapon against a controlled target.
  const anchor = new ZombieState();
  Object.assign(anchor, { x: 14.5, y: 14.5, health: 2 });
  city.state.zombies.set("anchor", anchor);
  let expectedKills = 0;
  for (const [type, damage] of [["pistol", 1], ["shotgun", 3], ["rifle", 2], ["smg", 1]]) {
    const pickup = city.state.weaponPickups.get(type);
    if (pickup) {
      Object.assign(player, { x: pickup.x, y: pickup.y });
      Object.assign(teammate, { x: pickup.x, y: pickup.y });
      a.send("pickup-weapon", { pickupId: type });
      await waitFor(() => b.state.players.get(a.sessionId).weaponType === type, `equip ${type}`);
      b.send("pickup-weapon", { pickupId: type });
      assert.ok(!a.state.weaponPickups.has(type));
      assert.ok(!b.state.weaponPickups.has(type));
    }
    Object.assign(player, { x: 2.5, y: 1.5, angle: 0 });
    Object.assign(teammate, { x: 2.5, y: 1.5, angle: 0 });
    const target = new ZombieState();
    Object.assign(target, { x: 4.5, y: 1.5, health: damage });
    city.state.zombies.set(type, target);
    await delay(850);
    a.send("fire");
    await waitFor(() => b.state.players.get(a.sessionId).kills === expectedKills + 1, `${type} kill replicated`);
    expectedKills++;
    assert.ok(!b.state.zombies.has(type));
    assert.deepEqual(shots.at(-1), { hit: true, weaponType: type });
    assert.equal(b.state.players.get(a.sessionId).points, expectedKills * ZOMBIE_POINTS);
    assert.equal(b.state.players.get(b.sessionId).weaponType, "pistol");
  }
  assert.ok(!b.state.zombies.has(PAUL.id), "Paul does not spawn early");
  city.elapsed = PAUL.firstAppearance - 0.05;
  await waitFor(() => a.state.zombies.has(PAUL.id) && b.state.zombies.has(PAUL.id), "shared Paul spawn");
  const boss = city.state.zombies.get(PAUL.id);
  assert.equal(b.state.zombies.get(PAUL.id).health, PAUL.health);
  assert.ok(ZOMBIE_GATES.some(({ x, y, dx, dy }) =>
    Math.hypot(boss.x - (x + 0.5 + dx * 0.69), boss.y - (y + 0.5 + dy * 0.69)) < 0.2,
  ));

  // Use a clear lane so the two clients can verify all four hits are required.
  city.spawnedZombies = HORDE_SIZE;
  for (const id of city.state.zombies.keys()) {
    if (id !== PAUL.id) city.state.zombies.delete(id);
  }
  Object.assign(boss, { x: 5.5, y: 1.5 });
  player.weaponType = "shotgun";
  for (const hp of [9, 6, 3]) {
    a.send("fire");
    await waitFor(() => b.state.zombies.get(PAUL.id)?.health === hp, `Paul at ${hp} HP`);
    assert.equal(b.state.players.get(a.sessionId).points, expectedKills * ZOMBIE_POINTS);
    await delay(800);
  }
  a.send("fire");
  await waitFor(() => !b.state.zombies.has(PAUL.id), "Paul defeated");
  const total = expectedKills * ZOMBIE_POINTS + PAUL.points;
  assert.equal(b.state.players.get(a.sessionId).points, total);
  assert.equal(a.state.players.get(b.sessionId).points, 0);
  assert.equal(b.state.players.get(a.sessionId).kills, expectedKills + 1);
  assert.equal(b.state.paulDefeated, true);
  assert.equal(b.state.undeadRemaining, HORDE_SIZE - expectedKills);

  Object.assign(teammate, { x: MEGHAN.x, y: MEGHAN.y });
  b.send("rescue");
  await delay(100);
  assert.equal(b.state.gameOver, false, "the horde must still be cleared");

  // Skip to the last enemy without waiting out every gate spawn.
  city.state.undeadRemaining = 1;
  city.state.zombies.clear();
  const last = new ZombieState();
  Object.assign(last, { x: 4.5, y: 1.5 });
  city.state.zombies.set("last-zombie", last);
  await delay(800);
  a.send("fire");
  await waitFor(() => b.state.undeadRemaining === 0, "last horde kill unlocks rescue");
  assert.ok(!b.state.zombies.size, "Paul and the horde do not respawn");
  a.send("rescue");
  await delay(100);
  assert.equal(a.state.gameOver, false, "a distant survivor cannot rescue remotely");
  b.send("rescue");
  await waitFor(() => [a, b].every((room) => room.state.gameOver && room.state.result === "cleared"), "rescue is a shared win");
  a.send("restart");
  await waitFor(() => !b.state.gameOver &&
    b.state.players.get(a.sessionId).weaponType === "pistol" &&
    b.state.players.get(a.sessionId).points === 0, "fresh survival attempt");
  assert.ok(!b.state.zombies.has(PAUL.id));
  assert.equal(b.state.undeadRemaining, HORDE_SIZE);
  assert.equal(b.state.paulDefeated, false);
  await expectGateSpawn(0);
  player.alive = false;
  teammate.alive = false;
  await waitFor(() => b.state.gameOver && b.state.result === "overrun", "crew wipe");
});
