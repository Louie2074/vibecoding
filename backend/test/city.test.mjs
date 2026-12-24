import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { Server } from "@colyseus/core";
import { Client } from "@colyseus/sdk";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { CityRoom } from "../dist/backend/src/rooms/CityRoom.js";
import { hasLineOfSight, tileAt } from "../dist/shared/cityMap.js";
import { ZombieState } from "../dist/shared/gameState.js";

async function waitFor(predicate, description) {
  const deadline = Date.now() + 2500;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, `Timed out: ${description}`);
    await delay(20);
  }
}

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

  a.send("input", { forward: 1 });
  await waitFor(() => b.state.players.get(a.sessionId).x > 2.6, "remote movement");
  a.send("input", { forward: 0 });
  for (const pickup of a.state.weaponPickups.values()) {
    assert.equal(tileAt(pickup.x, pickup.y), "0");
  }

  const player = city.state.players.get(a.sessionId);
  const teammate = city.state.players.get(b.sessionId);
  const shots = [];
  a.onMessage("shot", (message) => shots.push(message.hit));
  Object.assign(player, { x: 2.5, y: 2.5, angle: 0 });
  const occludedZombie = new ZombieState();
  Object.assign(occludedZombie, { x: 5.5, y: 2.5, health: 2 });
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
});
