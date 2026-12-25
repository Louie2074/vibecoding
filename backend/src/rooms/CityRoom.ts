import { Client, Room } from "@colyseus/core";
import {
  CityState,
  PlayerState,
  ZombieState,
  WeaponPickupState,
} from "../../../shared/gameState.js";
import { CITY_LAYOUT_VERSION, hasLineOfSight, moveInCity, ZOMBIE_GATES } from "../../../shared/cityMap.js";
import { PICKUP_RADIUS, weaponStats } from "../../../shared/weapons.js";
import { PAUL, ZOMBIE_POINTS } from "../../../shared/enemies.js";
import { HORDE_SIZE, MEGHAN } from "../../../shared/campaign.js";
import { applyMovement, MAX_PENDING_INPUTS, MOVEMENT_STEP, type MovementCommand, type PlayerInput } from "../../../shared/movement.js";
import { chaseWaypoint, cityCell, distancesFrom } from "./zombieRoutes.js";

const PLAYER_SPAWNS = [
  { x: 2.5, y: 7.5 },
  { x: 4.5, y: 7.5 },
  { x: 6.5, y: 7.5 },
  { x: 8.5, y: 7.5 },
];

const WEAPON_PICKUP_SPAWNS = [
  { weaponType: "shotgun", x: 6.5, y: 8.5 },
  { weaponType: "rifle", x: 16.5, y: 15.5 },
  { weaponType: "smg", x: 7.5, y: 12.5 },
] as const;

const clampInput = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(-1, Math.min(1, value))
    : 0;

export class CityRoom extends Room {
  maxClients = 4;
  state = new CityState();

  private elapsed = 0;
  private nextSpawnAt = 0.75;
  private spawnedZombies = 0;
  private playerInputs = new Map<string, PlayerInput & { expiresAt: number }>();
  private movementQueues = new Map<string, MovementCommand[]>();
  private lastAirCommandAt = new Map<string, number>();
  private pendingFire = new Map<string, { client: Client; sequence: number }>();
  private spawnIndexes = new Map<string, number>();
  private nextShotAt = new Map<string, number>();
  private nextZombieAttackAt = new Map<string, number>();
  private routes = new Map<number, Int16Array>();

  onCreate() {
    this.state.mapVersion = CITY_LAYOUT_VERSION;
    this.resetWeaponPickups();
    this.setFixedTimestep(({ dt }) => this.simulate(dt), 1 / MOVEMENT_STEP);
  }

  onJoin(client: Client) {
    const occupied = new Set(this.spawnIndexes.values());
    const spawnIndex = PLAYER_SPAWNS.findIndex((_, index) => !occupied.has(index));
    const spawn = PLAYER_SPAWNS[spawnIndex];
    const player = new PlayerState();
    player.x = spawn.x;
    player.y = spawn.y;
    this.spawnIndexes.set(client.sessionId, spawnIndex);
    this.state.players.set(client.sessionId, player);
    console.info(`[city] ${client.sessionId} joined room ${this.roomId}`);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.playerInputs.delete(client.sessionId);
    this.movementQueues.delete(client.sessionId);
    this.lastAirCommandAt.delete(client.sessionId);
    this.pendingFire.delete(client.sessionId);
    this.spawnIndexes.delete(client.sessionId);
    this.nextShotAt.delete(client.sessionId);
    console.info(`[city] ${client.sessionId} left room ${this.roomId}`);
  }

  messages = {
    "select-character": (
      client: Client,
      message: { characterIndex?: unknown },
    ) => {
      const player = this.state.players.get(client.sessionId);
      const index = message?.characterIndex;
      if (
        !player ||
        typeof index !== "number" ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= PLAYER_SPAWNS.length
      ) {
        return;
      }
      if (this.state.started && player.characterIndex >= 0) {
        client.send("character-rejected", {
          characterIndex: index,
          reason: "The run has already started.",
        });
        return;
      }

      for (const [sessionId, otherPlayer] of this.state.players.entries()) {
        if (
          sessionId !== client.sessionId &&
          otherPlayer.characterIndex === index
        ) {
          client.send("character-rejected", {
            characterIndex: index,
            reason: "That survivor is already taken.",
          });
          return;
        }
      }

      player.characterIndex = index;
    },

    start: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.characterIndex < 0) {
        client.send("start-rejected", "Choose an available survivor first.");
        return;
      }
      if (this.state.gameOver) {
        this.restartRun();
        return;
      }
      this.state.started = true;
    },

    input: (client: Client, message: Partial<PlayerInput>) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.characterIndex < 0 || !player.alive) {
        return;
      }
      this.playerInputs.set(client.sessionId, {
        forward: clampInput(message?.forward),
        strafe: clampInput(message?.strafe),
        turn: clampInput(message?.turn),
        expiresAt: this.elapsed + 0.25,
      });
    },

    move: (client: Client, batch: unknown) => {
      const id = client.sessionId;
      const player = this.state.players.get(id);
      if (!this.state.started || this.state.gameOver || !player?.alive ||
          player.characterIndex < 0 || !Array.isArray(batch) ||
          batch.length > MAX_PENDING_INPUTS) return;
      let queue = this.movementQueues.get(id);
      if (!queue) {
        queue = [];
        this.movementQueues.set(id, queue);
        this.playerInputs.delete(id);
      }
      let latest = queue.at(-1)?.sequence ?? player.inputAck;
      for (const command of batch as (Partial<MovementCommand> | null)[]) {
        if (queue.length >= MAX_PENDING_INPUTS) break;
        const sequence = command?.sequence;
        if (typeof sequence !== "number" || !Number.isSafeInteger(sequence) || sequence <= latest) continue;
        queue.push({
          sequence,
          forward: clampInput(command?.forward),
          strafe: clampInput(command?.strafe),
          turn: clampInput(command?.turn),
          jump: command?.jump === true,
        });
        latest = sequence;
      }
    },

    fire: (client: Client, message?: { afterSequence?: unknown }) => {
      const id = client.sessionId;
      const sequence = message?.afterSequence;
      const lastQueued = this.movementQueues.get(id)?.at(-1)?.sequence;
      const player = this.state.players.get(id);
      if (player?.alive && typeof sequence === "number" && Number.isSafeInteger(sequence) &&
          lastQueued !== undefined && sequence > player.inputAck && sequence <= lastQueued) {
        this.pendingFire.set(id, { client, sequence });
        return;
      }
      this.fireFor(client);
    },

    "pickup-weapon": (client: Client, message: { pickupId?: unknown }) => {
      const player = this.state.players.get(client.sessionId);
      if (
        !player ||
        !player.alive ||
        player.characterIndex < 0 ||
        !this.state.started ||
        this.state.gameOver
      ) {
        return;
      }
      const pickupId = message?.pickupId;
      if (typeof pickupId !== "string") {
        return;
      }
      const pickup = this.state.weaponPickups.get(pickupId);
      if (
        !pickup ||
        Math.hypot(player.x - pickup.x, player.y - pickup.y) > PICKUP_RADIUS ||
        !hasLineOfSight(player, pickup)
      ) {
        return;
      }
      player.weaponType = pickup.weaponType;
      this.state.weaponPickups.delete(pickupId);
    },

    rescue: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player?.alive || player.characterIndex < 0 || !this.state.started || this.state.gameOver ||
          this.state.undeadRemaining !== 0 || !this.state.paulDefeated ||
          Math.hypot(player.x - MEGHAN.x, player.y - MEGHAN.y) > MEGHAN.rescueRadius ||
          !hasLineOfSight(player, MEGHAN)) return;
      this.finishRun("cleared");
    },

    restart: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.characterIndex < 0 || !this.state.gameOver) {
        return;
      }
      this.restartRun();
    },
  };

  private simulate(delta: number) {
    if (!this.state.started || this.state.gameOver) {
      return;
    }
    this.elapsed += delta;

    for (const [sessionId, player] of this.state.players.entries()) {
      if (!player.alive || player.characterIndex < 0) {
        player.airTime = 0;
        this.lastAirCommandAt.delete(sessionId);
        this.movementQueues.get(sessionId)?.splice(0);
        this.pendingFire.delete(sessionId);
        continue;
      }
      const queue = this.movementQueues.get(sessionId);
      if (queue) {
        const command = queue.shift();
        if (command) {
          applyMovement(player, command, delta);
          player.inputAck = command.sequence;
          if (player.airTime > 0) this.lastAirCommandAt.set(sessionId, this.elapsed);
          else this.lastAirCommandAt.delete(sessionId);
        } else if (player.airTime > 0 && this.elapsed - (this.lastAirCommandAt.get(sessionId) ?? 0) > 0.18) {
          // A paused tab must not leave its survivor suspended indefinitely.
          player.airTime = Math.max(0, player.airTime - delta);
        }
        const shot = this.pendingFire.get(sessionId);
        if (shot && shot.sequence <= player.inputAck) {
          this.pendingFire.delete(sessionId);
          this.fireFor(shot.client);
        }
        continue;
      }
      const input = this.playerInputs.get(sessionId);
      if (input && input.expiresAt > this.elapsed) applyMovement(player, input, delta);
    }

    this.updateZombies(delta);
    if (
      [...this.state.players.values()].every(
        (player) => player.characterIndex < 0 || !player.alive,
      )
    ) {
      this.finishRun("overrun");
      return;
    }
    this.spawnZombie();
    this.spawnPaul();
  }

  private spawnZombie() {
    if (this.elapsed < this.nextSpawnAt || this.spawnedZombies >= HORDE_SIZE) return;
    const gate = ZOMBIE_GATES[this.spawnedZombies % ZOMBIE_GATES.length];
    this.spawnAtGate(`zombie-${++this.spawnedZombies}`, gate);
    this.nextSpawnAt = this.elapsed + Math.max(1.6, 3.6 - this.elapsed / 90);
  }

  private spawnPaul() {
    if (this.elapsed < PAUL.firstAppearance || this.state.paulDefeated || this.state.zombies.has(PAUL.id)) return;
    // Use the nearest gate to the crew so the boss actually reaches the fight.
    const survivors = [...this.state.players.values()].filter(
      (player) => player.alive && player.characterIndex >= 0,
    );
    if (!survivors.length) return;
    const distanceToCrew = (gate: (typeof ZOMBIE_GATES)[number]) =>
      Math.min(...survivors.map(({ x, y }) => Math.hypot(x - gate.x - 0.5, y - gate.y - 0.5)));
    // Prefer a gate out of immediate melee range, even if the crew is camping a doorway.
    const ordered = [...ZOMBIE_GATES].sort((a, b) => distanceToCrew(a) - distanceToCrew(b));
    const gate = ordered.find((candidate) => distanceToCrew(candidate) >= 3) ?? ordered[0];
    this.spawnAtGate(PAUL.id, gate, PAUL.health);
  }

  private spawnAtGate(id: string, gate: (typeof ZOMBIE_GATES)[number], health?: number) {
    const zombie = new ZombieState();
    if (health !== undefined) zombie.health = health;
    // Start just beyond the wall face so the actor clears its collision radius.
    zombie.x = gate.x + 0.5 + gate.dx * 0.69;
    zombie.y = gate.y + 0.5 + gate.dy * 0.69;
    this.state.zombies.set(id, zombie);
  }

  private updateZombies(delta: number) {
    // Retain fields while a targeted survivor stays in the same tile.
    const activeRoutes = new Map<number, Int16Array>();
    for (const [zombieId, zombie] of this.state.zombies.entries()) {
      let nearest:
        | { player: InstanceType<typeof PlayerState>; distance: number }
        | undefined;

      for (const player of this.state.players.values()) {
        if (!player.alive || player.characterIndex < 0) {
          continue;
        }
        const distance = Math.hypot(player.x - zombie.x, player.y - zombie.y);
        if (!nearest || distance < nearest.distance) {
          nearest = { player, distance };
        }
      }

      if (!nearest) {
        continue;
      }

      const target = nearest.player;
      const boss = zombieId === PAUL.id;
      const visible = hasLineOfSight(zombie, target);
      if (nearest.distance <= (boss ? 1 : 0.8) && visible) {
        const nextAttack = this.nextZombieAttackAt.get(zombieId) ?? 0;
        if (this.elapsed >= nextAttack) {
          target.health = Math.max(0, target.health - (boss ? 10 : 5));
          target.alive = target.health > 0;
          this.nextZombieAttackAt.set(zombieId, this.elapsed + 1);
        }
        continue;
      }

      let waypoint = { x: target.x, y: target.y };
      if (!visible) {
        const cell = cityCell(target);
        const route = activeRoutes.get(cell) ?? this.routes.get(cell) ?? distancesFrom(target);
        activeRoutes.set(cell, route);
        waypoint = chaseWaypoint(zombie, target, route);
      }
      const dx = waypoint.x - zombie.x;
      const dy = waypoint.y - zombie.y;
      const step = Math.min(1, ((boss ? 0.92 : 0.8) * delta) / (Math.hypot(dx, dy) || 1));
      moveInCity(zombie, dx * step, dy * step);
    }
    this.routes = activeRoutes;
  }

  private fireFor(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (
      !player ||
      !player.alive ||
      player.characterIndex < 0 ||
      !this.state.started ||
      this.state.gameOver
    ) {
      return;
    }
    if (this.elapsed + 1e-6 < (this.nextShotAt.get(client.sessionId) ?? 0)) {
      return;
    }
    const weapon = weaponStats(player.weaponType);
    this.nextShotAt.set(client.sessionId, this.elapsed + weapon.cooldown);

    let targetId: string | undefined;
    let targetDistance = Number.POSITIVE_INFINITY;
    for (const [zombieId, zombie] of this.state.zombies.entries()) {
      const dx = zombie.x - player.x;
      const dy = zombie.y - player.y;
      const distance = Math.hypot(dx, dy);
      const angle = this.angleDifference(Math.atan2(dy, dx), player.angle);
      if (
        distance < targetDistance &&
        distance < weapon.range &&
        Math.abs(angle) < weapon.spread &&
        hasLineOfSight(player, zombie)
      ) {
        targetId = zombieId;
        targetDistance = distance;
      }
    }

    if (targetId === undefined) {
      client.send("shot", { hit: false, weaponType: player.weaponType });
      return;
    }
    const zombie = this.state.zombies.get(targetId);
    if (!zombie) return;
    client.send("shot", { hit: true, weaponType: player.weaponType });
    zombie.health -= weapon.damage;
    if (zombie.health <= 0) {
      this.state.zombies.delete(targetId);
      player.kills += 1;
      const boss = targetId === PAUL.id;
      player.points += boss ? PAUL.points : ZOMBIE_POINTS;
      if (boss) this.state.paulDefeated = true;
      else this.state.undeadRemaining -= 1;
      this.nextZombieAttackAt.delete(targetId);
    }
  }

  private restartRun() {
    this.elapsed = 0;
    this.nextSpawnAt = 0.75;
    this.state.undeadRemaining = HORDE_SIZE;
    this.state.paulDefeated = false;
    this.spawnedZombies = 0;
    this.nextZombieAttackAt.clear();
    this.nextShotAt.clear();
    this.movementQueues.clear();
    this.lastAirCommandAt.clear();
    this.pendingFire.clear();
    this.state.gameOver = false;
    this.state.result = "";
    for (const [sessionId, player] of this.state.players.entries()) {
      const spawn = PLAYER_SPAWNS[this.spawnIndexes.get(sessionId) ?? 0];
      player.x = spawn.x;
      player.y = spawn.y;
      player.angle = 0;
      player.airTime = 0;
      player.health = 100;
      player.kills = 0;
      player.points = 0;
      player.alive = true;
      player.weaponType = "pistol";
      this.playerInputs.delete(sessionId);
    }
    this.state.zombies.clear();
    this.resetWeaponPickups();
  }

  private finishRun(result: "cleared" | "overrun") {
    this.state.gameOver = true;
    this.state.result = result;
  }

  private resetWeaponPickups() {
    this.state.weaponPickups.clear();
    WEAPON_PICKUP_SPAWNS.forEach((spawn) => {
      const pickup = new WeaponPickupState();
      pickup.weaponType = spawn.weaponType;
      pickup.x = spawn.x;
      pickup.y = spawn.y;
      this.state.weaponPickups.set(spawn.weaponType, pickup);
    });
  }

  private angleDifference(first: number, second: number) {
    let difference = first - second;
    while (difference > Math.PI) difference -= Math.PI * 2;
    while (difference < -Math.PI) difference += Math.PI * 2;
    return difference;
  }
}
