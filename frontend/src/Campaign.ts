import { HORDE_SIZE, MEGHAN } from "../../shared/campaign.js";
import { hasLineOfSight, moveInCity, tileAt, ZOMBIE_GATES } from "../../shared/cityMap.js";
import { EPSTEIN, ZOMBIE_POINTS } from "../../shared/enemies.js";
import { applyMovement, EYE_HEIGHT, jumpHeight, MOVEMENT_STEP, type PlayerInput } from "../../shared/movement.js";
import { PICKUP_RADIUS, weaponStats } from "../../shared/weapons.js";
import { chaseWaypoint, cityCell, distancesFrom } from "./zombieRoutes.js";
import { shortestAngle } from "./scenes/smoothPose.js";

const NPC_RADIUS = 1.35;

export const ALLIES = {
  ben: { x: 8.5, y: 7.5, name: "Ben" },
  doug: { x: 16.5, y: 16.5, name: "Doug" },
  louis: { x: 25.5, y: 16.5, name: "Louis" },
  aiden: { x: 16.5, y: 34.5, name: "Aiden Regan" },
} as const;

type Ally = keyof typeof ALLIES;
type Point = { x: number; y: number };
type Zombie = Point & { health: number; nextAttackAt: number };
type Pickup = Point & { weaponType: string };
type Projectile = Point & { dx: number; dy: number };

export class Campaign {
  readonly graham = {
    x: 2.5, y: 7.5, angle: 0, pitch: 0, airTime: 0, health: 100,
    weaponType: "pistol", weapons: ["pistol"] as string[], equippedSlot: 0, kills: 0, points: 0,
  };
  readonly zombies = new Map<string, Zombie>();
  readonly projectiles: Projectile[] = [];
  readonly weaponPickups = new Map<string, Pickup>([
    ["rifle", { weaponType: "rifle", x: 34.5, y: 25.5 }],
    ["smg", { weaponType: "smg", x: 16.5, y: 12.5 }],
    ["lightsaber", { weaponType: "lightsaber", x: 25.5, y: 25.5 }],
  ]);
  stage: "horde" | "boss" | "rescue" | "extract" | "cleared" | "overrun" = "horde";
  undeadRemaining = HORDE_SIZE;
  meghanLocated = false;
  dispatch = "Sam Elstad: Ben’s up ahead with a shotgun. Clear the streets.";
  private elapsed = 0;
  private nextSpawnAt = 2;
  private spawned = 0;
  private nextShotAt = 0;
  private nextBossShotAt = 0;
  private nextDrop = 0;
  private receivedAid = new Set<Ally>();
  private route?: { cell: number; distances: Int16Array };

  get finished() {
    return this.stage === "cleared" || this.stage === "overrun";
  }

  advance(input: PlayerInput) {
    if (this.finished) return;
    this.elapsed += MOVEMENT_STEP;
    applyMovement(this.graham, input, MOVEMENT_STEP);
    if (this.stage === "horde" && this.spawned < HORDE_SIZE && this.elapsed >= this.nextSpawnAt) {
      const gate = ZOMBIE_GATES[this.spawned % ZOMBIE_GATES.length];
      this.spawnAtGate(`zombie-${++this.spawned}`, gate, 2);
      this.nextSpawnAt = this.elapsed + 2.7;
    }

    const player = this.graham;
    const cell = cityCell(player);
    for (const [id, zombie] of this.zombies) {
      const boss = id === EPSTEIN.id;
      const visible = hasLineOfSight(zombie, player);
      if (visible && Math.hypot(player.x - zombie.x, player.y - zombie.y) <= (boss ? 1 : 0.8)) {
        if (this.elapsed >= zombie.nextAttackAt) {
          zombie.nextAttackAt = this.elapsed + 1;
          player.health = Math.max(0, player.health - (boss ? 10 : 5));
          if (!player.health) {
            this.stage = "overrun";
            return;
          }
        }
        continue;
      }

      if (!visible && this.route?.cell !== cell) {
        this.route = { cell, distances: distancesFrom(player) };
      }
      const waypoint = visible ? player : chaseWaypoint(zombie, player, this.route!.distances);
      const dx = waypoint.x - zombie.x;
      const dy = waypoint.y - zombie.y;
      const step = Math.min(1, (boss ? 0.92 : 0.8) * MOVEMENT_STEP / (Math.hypot(dx, dy) || 1));
      moveInCity(zombie, dx * step, dy * step);
    }

    const boss = this.zombies.get(EPSTEIN.id);
    if (boss && hasLineOfSight(boss, player) && this.elapsed >= this.nextBossShotAt) {
      const dx = player.x - boss.x;
      const dy = player.y - boss.y;
      const distance = Math.hypot(dx, dy) || 1;
      this.projectiles.push({ x: boss.x, y: boss.y, dx: dx / distance, dy: dy / distance });
      this.nextBossShotAt = this.elapsed + EPSTEIN.shotCooldown;
    }
    this.advanceProjectiles();
  }

  private advanceProjectiles() {
    const player = this.graham;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const shot = this.projectiles[i];
      shot.x += shot.dx * EPSTEIN.shotSpeed * MOVEMENT_STEP;
      shot.y += shot.dy * EPSTEIN.shotSpeed * MOVEMENT_STEP;
      if (tileAt(shot.x, shot.y) !== "0") {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (Math.hypot(player.x - shot.x, player.y - shot.y) > EPSTEIN.shotRadius + 0.18) continue;
      this.projectiles.splice(i, 1);
      player.health = Math.max(0, player.health - EPSTEIN.shotDamage);
      if (!player.health) {
        this.stage = "overrun";
        return;
      }
    }
  }

  fire() {
    if (this.finished || this.elapsed + 1e-6 < this.nextShotAt) return;
    const player = this.graham;
    const weapon = weaponStats(player.weaponType);
    this.nextShotAt = this.elapsed + weapon.cooldown;
    const eyeHeight = EYE_HEIGHT + jumpHeight(player.airTime);
    const slope = Math.tan(player.pitch);
    let target: [string, Zombie] | undefined;
    let nearest: number = weapon.range;
    for (const entry of this.zombies) {
      const [id, zombie] = entry;
      const dx = zombie.x - player.x;
      const dy = zombie.y - player.y;
      const distance = Math.hypot(dx, dy);
      const shotHeight = eyeHeight + slope * distance;
      const targetHeight = id === EPSTEIN.id ? 2.35 : 2.05;
      const bodyRadius = id === EPSTEIN.id ? 0.55 : 0.42;
      const aim = Math.abs(shortestAngle(Math.atan2(dy, dx) - player.angle));
      const allowed = weapon.spread + Math.atan(bodyRadius / Math.max(distance, 0.2));
      if (shotHeight >= -0.05 && shotHeight <= targetHeight && distance < nearest && aim < allowed &&
          hasLineOfSight(player, zombie)) {
        target = entry;
        nearest = distance;
      }
    }
    if (!target) return { hit: false, weaponType: player.weaponType };

    const [id, zombie] = target;
    zombie.health -= weapon.damage;
    if (zombie.health <= 0) {
      this.zombies.delete(id);
      player.kills++;
      if (id === EPSTEIN.id) {
        player.points += EPSTEIN.points;
        this.stage = "rescue";
        this.meghanLocated = true;
        this.dispatch = "Meghan: Graham, I’m here. Follow the green marker.";
      } else {
        player.points += ZOMBIE_POINTS;
        if (--this.undeadRemaining === 0) this.startBossFight();
      }
    }
    return { hit: true, weaponType: player.weaponType };
  }

  switchWeapon() {
    if (this.finished || this.graham.weapons.length < 2) return;
    this.graham.equippedSlot = this.graham.equippedSlot === 0 ? 1 : 0;
    this.graham.weaponType = this.graham.weapons[this.graham.equippedSlot];
  }

  get interaction() {
    if (this.finished) return;
    if (this.stage === "rescue" && this.canReach(MEGHAN, MEGHAN.rescueRadius)) {
      return { label: "Rescue Meghan", perform: () => {
        this.stage = "extract";
        this.dispatch = "Meghan: I’ll take the service lane. Meet me at Aiden’s van.";
      } };
    }
    if (this.stage === "extract" && this.canReach(ALLIES.aiden, NPC_RADIUS)) {
      return { label: "Leave with Aiden", perform: () => { this.stage = "cleared"; } };
    }

    for (const [id, ally] of Object.entries(ALLIES) as [Ally, (typeof ALLIES)[Ally]][]) {
      if (this.receivedAid.has(id) || !this.canReach(ally, NPC_RADIUS)) continue;
      return { label: `Talk to ${ally.name}`, perform: () => this.talkTo(id) };
    }

    let nearest: [string, Pickup] | undefined;
    let distance = PICKUP_RADIUS;
    for (const pickup of this.weaponPickups) {
      if (this.graham.weapons.includes(pickup[1].weaponType)) continue;
      if (this.canReach(pickup[1], distance)) {
        nearest = pickup;
        distance = this.distanceTo(pickup[1]);
      }
    }
    if (nearest) {
      const [id, pickup] = nearest;
      return { label: `Pick up ${pickup.weaponType}`, perform: () => this.takeWeapon(id, pickup) };
    }
  }

  private takeWeapon(id: string, pickup: Pickup) {
    const player = this.graham;
    if (player.weapons.includes(pickup.weaponType)) return;
    this.weaponPickups.delete(id);
    if (player.weapons.length < 2) {
      player.weapons.push(pickup.weaponType);
      player.equippedSlot = player.weapons.length - 1;
    } else {
      this.dropWeapon(player.weapons[player.equippedSlot]);
      player.weapons[player.equippedSlot] = pickup.weaponType;
    }
    player.weaponType = pickup.weaponType;
  }

  private dropWeapon(weaponType: string) {
    this.weaponPickups.set(`dropped-${++this.nextDrop}`, {
      weaponType,
      x: this.graham.x,
      y: this.graham.y,
    });
  }

  private talkTo(id: Ally) {
    if (id === "doug" && this.graham.health === 100) {
      this.dispatch = "Doug: You’re good for now. Come back if you get hurt.";
      return;
    }
    this.receivedAid.add(id);
    switch (id) {
      case "ben":
        this.takeWeapon("ben-shotgun", { weaponType: "shotgun", x: ALLIES.ben.x, y: ALLIES.ben.y });
        this.dispatch = "Ben: Take my shotgun. Keep moving when they close in.";
        break;
      case "doug":
        this.graham.health = Math.min(100, this.graham.health + 50);
        this.dispatch = "Doug: That should hold. Go find Meghan.";
        break;
      case "louis":
        this.meghanLocated = true;
        this.dispatch = "Louis: I saw Meghan west of here. I marked her on your map.";
        break;
      case "aiden":
        this.dispatch = "Aiden: I’ve got the van running. Bring Meghan here when she’s free.";
        break;
    }
  }

  private distanceTo(point: Point) {
    return Math.hypot(this.graham.x - point.x, this.graham.y - point.y);
  }

  private canReach(point: Point, radius: number) {
    return this.distanceTo(point) <= radius && hasLineOfSight(this.graham, point);
  }

  private startBossFight() {
    this.stage = "boss";
    this.dispatch = "Sam Elstad: The streets are clear. Epstein’s coming through a gate.";
    const distance = (gate: (typeof ZOMBIE_GATES)[number]) => this.distanceTo({ x: gate.x + 0.5, y: gate.y + 0.5 });
    const gates = [...ZOMBIE_GATES].sort((a, b) => distance(a) - distance(b));
    const gate = gates.find((candidate) => distance(candidate) >= 3) ?? gates[0];
    this.spawnAtGate(EPSTEIN.id, gate, EPSTEIN.health);
  }

  private spawnAtGate(id: string, gate: (typeof ZOMBIE_GATES)[number], health: number) {
    this.zombies.set(id, {
      x: gate.x + 0.5 + gate.dx * 0.69,
      y: gate.y + 0.5 + gate.dy * 0.69,
      health,
      nextAttackAt: 0,
    });
  }
}
