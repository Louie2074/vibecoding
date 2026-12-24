import { Client, Room } from "@colyseus/core";
import {
  CityState,
  PlayerState,
  ZombieState,
  WeaponPickupState,
} from "../../../shared/gameState.js";

const CITY_MAP = [
  "1111111111111111",
  "1000000000000001",
  "1002200000330001",
  "1002200000330001",
  "1000000000000001",
  "1000001100000001",
  "1000001100000001",
  "1000000000000001",
  "1003300000220001",
  "1003300000220001",
  "1000000000000001",
  "1000000110000001",
  "1000000110000001",
  "1000000000000001",
  "1000000000000001",
  "1111111111111111",
];

const PLAYER_SPAWNS = [
  { x: 2.5, y: 1.5 },
  { x: 5.5, y: 1.5 },
  { x: 8.5, y: 1.5 },
  { x: 13.5, y: 1.5 },
];

const ZOMBIE_SPAWNS = [
  { x: 5.5, y: 2.5 },
  { x: 13.5, y: 3.5 },
  { x: 3.5, y: 5.5 },
  { x: 12.5, y: 6.5 },
  { x: 5.5, y: 10.5 },
  { x: 10.5, y: 13.5 },
];

const WEAPON_PICKUP_SPAWNS = [
  { weaponType: "shotgun", x: 7.5, y: 4.5 },
  { weaponType: "rifle", x: 8.5, y: 11.5 },
  { weaponType: "smg", x: 2.5, y: 12.5 },
] as const;

const WEAPONS = {
  pistol: { damage: 1, cooldown: 0.24, range: 9, spread: 0.11 },
  smg: { damage: 1, cooldown: 0.1, range: 8, spread: 0.15 },
  shotgun: { damage: 3, cooldown: 0.75, range: 5, spread: 0.34 },
  rifle: { damage: 2, cooldown: 0.42, range: 12, spread: 0.07 },
} as const;
type WeaponType = keyof typeof WEAPONS;

type PlayerInput = {
  forward: number;
  strafe: number;
  turn: number;
};

const clampInput = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(-1, Math.min(1, value))
    : 0;

export class CityRoom extends Room {
  maxClients = 4;
  state = new CityState();

  private elapsed = 0;
  private playerInputs = new Map<string, PlayerInput>();
  private playerWeapons = new Map<string, WeaponType>();
  private spawnIndexes = new Map<string, number>();
  private nextShotAt = new Map<string, number>();
  private nextZombieAttackAt = new Map<string, number>();

  onCreate() {
    this.resetZombies();
    this.resetWeaponPickups();
    this.setSimulationInterval(() => this.simulate(0.05), 50);
  }

  onJoin(client: Client) {
    const spawnIndex = Math.min(
      this.state.players.size,
      PLAYER_SPAWNS.length - 1,
    );
    const spawn = PLAYER_SPAWNS[spawnIndex];
    const player = new PlayerState();
    player.x = spawn.x;
    player.y = spawn.y;
    this.spawnIndexes.set(client.sessionId, spawnIndex);
    this.state.players.set(client.sessionId, player);
    this.playerWeapons.set(client.sessionId, "pistol");
    player.weaponType = "pistol";
    console.info(`[city] ${client.sessionId} joined room ${this.roomId}`);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.playerInputs.delete(client.sessionId);
    this.playerWeapons.delete(client.sessionId);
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
      const index = message.characterIndex;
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
        forward: clampInput(message.forward),
        strafe: clampInput(message.strafe),
        turn: clampInput(message.turn),
      });
    },

    fire: (client: Client) => {
      this.fireFor(client);
    },

    "pickup-weapon": (client: Client, message: { pickupId?: unknown }) => {
      const player = this.state.players.get(client.sessionId);
      if (
        !player ||
        !player.alive ||
        !this.state.started ||
        this.state.gameOver
      ) {
        return;
      }
      const pickupId = message.pickupId;
      if (typeof pickupId !== "string") {
        return;
      }
      const pickup = this.state.weaponPickups.get(pickupId);
      if (!pickup || Math.hypot(player.x - pickup.x, player.y - pickup.y) > 1.1) {
        return;
      }
      if (!Object.hasOwn(WEAPONS, pickup.weaponType)) {
        return;
      }
      this.playerWeapons.set(client.sessionId, pickup.weaponType as WeaponType);
      player.weaponType = pickup.weaponType;
      this.state.weaponPickups.delete(pickupId);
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
    this.elapsed += delta;
    if (!this.state.started || this.state.gameOver) {
      return;
    }

    for (const [sessionId, player] of this.state.players.entries()) {
      const input = this.playerInputs.get(sessionId);
      if (!input || !player.alive || player.characterIndex < 0) {
        continue;
      }

      player.angle += input.turn * delta * 2.25;
      const length = Math.hypot(input.forward, input.strafe) || 1;
      const speed = (2.35 * delta) / length;
      const moveX =
        (Math.cos(player.angle) * input.forward -
          Math.sin(player.angle) * input.strafe) *
        speed;
      const moveY =
        (Math.sin(player.angle) * input.forward +
          Math.cos(player.angle) * input.strafe) *
        speed;

      if (!this.isSolid(player.x + moveX, player.y)) {
        player.x += moveX;
      }
      if (!this.isSolid(player.x, player.y + moveY)) {
        player.y += moveY;
      }
    }

    this.updateZombies(delta);
    if (this.state.zombies.size === 0) {
      this.finishRun("cleared");
    } else if (
      [...this.state.players.values()].every(
        (player) => player.characterIndex < 0 || !player.alive,
      )
    ) {
      this.finishRun("overrun");
    }
  }

  private updateZombies(delta: number) {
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

      const dx = nearest.player.x - zombie.x;
      const dy = nearest.player.y - zombie.y;
      if (nearest.distance > 0.8) {
        const step = (0.58 * delta) / nearest.distance;
        const moveX = dx * step;
        const moveY = dy * step;
        if (!this.isSolid(zombie.x + moveX, zombie.y)) {
          zombie.x += moveX;
        }
        if (!this.isSolid(zombie.x, zombie.y + moveY)) {
          zombie.y += moveY;
        }
      } else {
        const nextAttack = this.nextZombieAttackAt.get(zombieId) ?? 0;
        if (this.elapsed >= nextAttack) {
          nearest.player.health = Math.max(0, nearest.player.health - 5);
          nearest.player.alive = nearest.player.health > 0;
          this.nextZombieAttackAt.set(zombieId, this.elapsed + 1);
        }
      }
    }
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
    if (this.elapsed < (this.nextShotAt.get(client.sessionId) ?? 0)) {
      return;
    }
    const weapon = WEAPONS[this.playerWeapons.get(client.sessionId) ?? "pistol"];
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
        this.raycastDistance(player.x, player.y, player.angle) > distance - 0.25
      ) {
        targetId = zombieId;
        targetDistance = distance;
      }
    }

    if (!targetId) {
      return;
    }
    const zombie = this.state.zombies.get(targetId);
    if (!zombie) {
      return;
    }
    zombie.health -= weapon.damage;
    if (zombie.health <= 0) {
      this.state.zombies.delete(targetId);
      player.kills += 1;
    }
  }

  private restartRun() {
    this.elapsed = 0;
    this.nextZombieAttackAt.clear();
    this.nextShotAt.clear();
    this.state.gameOver = false;
    this.state.result = "";
    for (const [sessionId, player] of this.state.players.entries()) {
      const spawn = PLAYER_SPAWNS[this.spawnIndexes.get(sessionId) ?? 0];
      player.x = spawn.x;
      player.y = spawn.y;
      player.angle = 0;
      player.health = 100;
      player.kills = 0;
      player.alive = true;
      this.playerInputs.delete(sessionId);
    }
    this.resetZombies();
    this.resetWeaponPickups();
    for (const sessionId of this.state.players.keys()) {
      this.playerWeapons.set(sessionId, "pistol");
      const player = this.state.players.get(sessionId);
      if (player) player.weaponType = "pistol";
    }
  }

  private finishRun(result: "cleared" | "overrun") {
    this.state.gameOver = true;
    this.state.result = result;
  }

  private resetZombies() {
    this.state.zombies.clear();
    this.nextZombieAttackAt.clear();
    ZOMBIE_SPAWNS.forEach((spawn, index) => {
      const zombie = new ZombieState();
      zombie.x = spawn.x;
      zombie.y = spawn.y;
      zombie.health = 2;
      this.state.zombies.set(`zombie-${index + 1}`, zombie);
    });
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

  private isSolid(x: number, y: number) {
    return this.tileAt(x, y) !== "0";
  }

  private tileAt(x: number, y: number) {
    const mapY = Math.floor(y);
    const mapX = Math.floor(x);
    if (
      mapY < 0 ||
      mapY >= CITY_MAP.length ||
      mapX < 0 ||
      mapX >= CITY_MAP[0].length
    ) {
      return "1";
    }
    return CITY_MAP[mapY][mapX];
  }

  private raycastDistance(x: number, y: number, angle: number) {
    const step = 0.035;
    for (let distance = step; distance < 14; distance += step) {
      if (
        this.isSolid(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance,
        )
      ) {
        return distance;
      }
    }
    return 14;
  }

  private angleDifference(first: number, second: number) {
    let difference = first - second;
    while (difference > Math.PI) difference -= Math.PI * 2;
    while (difference < -Math.PI) difference += Math.PI * 2;
    return difference;
  }
}
