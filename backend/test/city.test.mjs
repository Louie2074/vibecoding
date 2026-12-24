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

test("city shares claims, movement, pickups, shot damage, and kills", async (t) => {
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

  a.send("input", { forward: 1 });
  await waitFor(() => b.state.players.get(a.sessionId).x > 2.6, "remote movement");
  a.send("input", { forward: 0 });
  const startAngle = a.state.players.get(a.sessionId).angle;
  const turn = { sequence: 1, forward: 0, strafe: 0, turn: 1 };
  a.send("move", [turn, turn, { ...turn, sequence: 2 }]);
  await waitFor(() => b.state.players.get(a.sessionId).inputAck === 2, "movement acknowledgement");
  assert.ok(Math.abs(b.state.players.get(a.sessionId).angle - startAngle - 2 * 2.25 / 60) < 1e-5);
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
  a.onMessage("shot", (message) => shots.push(message.hit));
  Object.assign(player, { x: 2.5, y: 2.5, angle: 0 });
  const occludedZombie = new ZombieState();
  Object.assign(occludedZombie, { x: 6.5, y: 2.5, health: 2 });
  assert.equal(hasLineOfSight(player, occludedZombie), false);
  city.state.zombies.clear();
  city.state.zombies.set("occluded", occludedZombie);
  a.send("fire");
  await waitFor(() => shots.length === 1, "blocked shot acknowledged");
  assert.equal(shots[0], false);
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
    assert.equal(shots.at(-1), true);
    assert.equal(b.state.players.get(b.sessionId).weaponType, "pistol");
  }
  player.alive = false;
  teammate.alive = false;
  await waitFor(() => b.state.gameOver && b.state.result === "overrun", "crew wipe");
  a.send("restart");
  await waitFor(() => !b.state.gameOver && b.state.players.get(a.sessionId).weaponType === "pistol", "fresh survival attempt");
  await expectGateSpawn(0);
});
