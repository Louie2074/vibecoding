import { Kit, ammo, perks, type Perk } from "./kit";
import { monsters, presets, sites, seedFor, type Kind, type Difficulty, type Mode } from "./rules";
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
type Zombie = Point & {
  health: number;
  kind?: Kind;
  extra?: boolean;
  rest?: number;
  action?: { at: number; dx: number; dy: number; distance: number };
  nextAttackAt: number;
};
type Pickup = Point & { weaponType: string };
type Projectile = Point & { acid?: boolean; left?: number; dx: number; dy: number };

export class Campaign {
  readonly graham = {
    x: 2.5,
    y: 7.5,
    angle: 0,
    pitch: 0,
    airTime: 0,
    health: 100,
    weaponType: "pistol",
    weapons: ["pistol"],
    equippedSlot: 0,
    kills: 0,
    points: 0,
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
  private receivedAid = new Set<Ally>();
  private route?: { cell: number; distances: Int16Array };

  readonly kit = new Kit(this.graham);
  readonly events: ("step" | "land" | "reload" | "danger" | "reward")[] = [];
  readonly pools: (Point & { until: number })[] = [];
  readonly stats = { shots: 0, hits: 0, damage: 0, best: 0, heads: 0, base: 0, skill: 0, side: 0, finish: 0 };
  wave = 1;
  paused = false;
  offers: Perk[] = [];
  locker = false;
  relay = 0;
  defending = false;
  warning = "";
  warningUntil = 0;
  private nextSpecial = 0;
  private immune = 0;
  private healAt = 0;
  private lastKill = -10;
  private streak = 0;
  private previous = "";
  private steps = 0;
  private sequence = 0;
  private inWave = 0;
  private patrol = 0;
  private randomState: number;
  private lastSpawn = 0;
  private get endless() {
    return this.mode !== "Campaign";
  }
  get rules() {
    return presets[this.difficulty];
  }
  get quota() {
    return this.endless
      ? Math.min(30, 4 + this.wave * 2 + (this.difficulty === "Nightmare" ? 3 : 0))
      : this.rules.groups[this.wave - 1];
  }
  constructor(
    readonly mode: Mode = "Campaign",
    readonly difficulty: Difficulty = "Story",
    readonly seed = seedFor(mode),
    readonly twoSlots = difficulty === "Story" && mode === "Campaign",
  ) {
    this.randomState = seed;
    this.undeadRemaining = this.endless ? this.quota : this.rules.groups.reduce((a, b) => a + b, 0);
    if (this.endless) this.dispatch = "Hold the streets. Find the gold caches and survive each wave.";
  }
  private roll() {
    this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }
  get accuracy() {
    return Math.round((this.stats.hits * 100) / Math.max(1, this.stats.shots));
  }
  get time() {
    return Math.floor(this.elapsed);
  }
  get frozen() {
    return this.finished || this.paused || !!this.offers.length;
  }
  private award(key: "base" | "skill" | "side" | "finish", n: number) {
    this.stats[key] += n;
    this.graham.points += n;
  }
  private offer() {
    const options = (Object.keys(perks) as Perk[]).filter(
      (p) =>
        !this.kit.perks.has(p) &&
        (p !== "blade" || this.kit.weapons.has("lightsaber")) &&
        (p !== "medic" || this.graham.health < 100) &&
        ((p !== "swap" && p !== "stock") || this.kit.weapons.size > 1),
    );
    while (options.length && this.offers.length < 3)
      this.offers.push(...options.splice(Math.floor(this.roll() * options.length), 1));
  }
  choose(p?: Perk) {
    if (!this.offers.length || (p && !this.offers.includes(p))) return;
    if (p === "armor") this.kit.armor = 35;
    else if (p === "medic") this.graham.health = Math.min(100, this.graham.health + 45);
    else if (p) this.kit.perks.add(p);
    this.offers = [];
  }
  private resupply() {
    for (const [name, gun] of this.kit.weapons)
      gun.reserve += ammo[name][0] * (this.kit.perks.has("stock") ? 2 : 1);
    this.graham.health = Math.min(100, this.graham.health + (this.difficulty === "Nightmare" ? 12 : 35));
    this.events.push("reward");
  }
  reload() {
    if (!this.frozen && this.kit.reload()) this.events.push("reload");
  }
  private alert(message: string, seconds = 1) {
    if (this.warningUntil > this.elapsed && message.endsWith("GATE")) return;
    this.warning = message;
    this.warningUntil = this.elapsed + seconds;
    this.events.push("danger");
  }
  private hurt(n: number) {
    if (this.elapsed < this.immune || this.finished) return;
    this.immune = this.elapsed + 0.72;
    const raw = Math.max(5, Math.ceil(n * this.rules.hurt)),
      absorbed = Math.min(this.kit.armor, raw);
    this.kit.armor -= absorbed;
    this.stats.damage += Math.min(this.graham.health, raw - absorbed);
    this.graham.health = Math.max(0, this.graham.health - raw + absorbed);
    if (!this.graham.health) this.stage = "overrun";
  }
  private gate() {
    const gates = ZOMBIE_GATES.map((g) => ({ x: g.x + 0.5 + g.dx * 0.78, y: g.y + 0.5 + g.dy * 0.78 }))
      .filter((p) => this.distanceTo(p) >= 4)
      .sort((a, b) => this.distanceTo(a) - this.distanceTo(b));
    const near = gates.slice(0, 5);
    const hidden = near.filter((p) => !hasLineOfSight(p, this.graham));
    const choices = hidden.length ? hidden : near;
    return choices[Math.floor(this.roll() * choices.length)];
  }
  private spawn(kind: Kind, extra = false) {
    const point = this.gate();
    const id = kind === "boss" ? EPSTEIN.id : "zombie-" + ++this.sequence;
    this.zombies.set(id, {
      ...point,
      kind,
      extra,
      health: kind === "boss" ? EPSTEIN.health : monsters[kind].hp,
      nextAttackAt: this.elapsed + 1,
    });
    if (hasLineOfSight(point, this.graham)) this.alert(kind.toUpperCase() + " AT THE GATE");
  }
  private nextWave() {
    this.lastKill = -10;
    this.wave++;
    this.inWave = 0;
    this.spawned = 0;
    this.stage = "horde";
    if (this.endless) this.undeadRemaining = this.quota;
    this.resupply();
    this.nextSpawnAt = this.elapsed + 4;
    this.dispatch = "Wave " + this.wave + " incoming. Reload or interact to start early.";
    this.offer();
  }
  private director() {
    if (this.zombies.size >= this.rules.cap) return;
    if (this.patrol > 0 && this.elapsed >= this.lastSpawn + 0.65) {
      this.spawn(this.patrol % 2 ? "walker" : "runner", true);
      this.patrol--;
      this.lastSpawn = this.elapsed;
      return;
    }
    if (this.stage !== "horde" || this.spawned >= this.quota) return;
    if (
      this.elapsed < this.nextSpawnAt &&
      (this.zombies.size || !this.spawned || this.elapsed - this.lastSpawn < 0.7)
    )
      return;
    if (!this.spawned && this.wave > 1) this.dispatch = "Sam: Wave " + this.wave + " is here. Watch the gates.";
    const i = ++this.spawned;
    const tier = this.wave + (this.difficulty === "Nightmare" ? 1 : 0);
    let kind: Kind = "walker";
    if (this.difficulty !== "Story" || this.endless) {
      if (i % 3 === 0) kind = "runner";
      if (tier >= 2 && i % 4 === 0) kind = "spitter";
      if (tier >= 3 && i % 5 === 0) kind = "brute";
      if (tier > 3 && i % 2 === 0 && kind === "walker") kind = this.roll() < 0.5 ? "spitter" : "runner";
    }
    this.spawn(kind);
    this.lastSpawn = this.elapsed;
    this.nextSpawnAt = this.elapsed + Math.max(0.85, 2.8 - 0.18 * tier);
  }
  private special(z: Zombie, kind: Kind, visible: boolean) {
    const t = this.elapsed,
      d = this.distanceTo(z);
    const charge = kind === "boss" && z.health <= EPSTEIN.health / 2;
    if (z.action) {
      const a = z.action;
      if (t < a.at) return true;
      if (kind === "spitter") {
        this.projectiles.push({ x: z.x, y: z.y, dx: a.dx, dy: a.dy, acid: true, left: a.distance });
      } else if (kind === "brute") {
        if (visible && d < 2.25) this.hurt(22);
      } else if (t < a.at + 0.55) {
        const x = z.x,
          y = z.y;
        moveInCity(z, a.dx * 0.14, a.dy * 0.14);
        if (visible && d < 0.95) {
          this.hurt(charge ? 14 : 9);
        } else if (Math.hypot(x - z.x, y - z.y) > 0.12) return true;
      }
      z.action = undefined;
      z.rest = t + 1.1;
      z.nextAttackAt = t + 2.7;
      return true;
    }
    if ((z.rest ?? 0) > t) return true;
    const range = charge ? 8 : kind === "runner" ? 5 : kind === "spitter" ? 9 : kind === "brute" ? 2 : 0;
    if (!range || !visible || d > range || t < z.nextAttackAt || t < this.nextSpecial) return false;
    this.nextSpecial = t + 1.3;
    z.action = {
      at: t + 0.85,
      dx: (this.graham.x - z.x) / (d || 1),
      dy: (this.graham.y - z.y) / (d || 1),
      distance: d,
    };
    this.alert(
      kind === "brute"
        ? "SLAM · BACK AWAY"
        : kind === "spitter"
          ? "ACID · MOVE"
          : charge
            ? "CHARGE · SIDESTEP"
            : "RUSH · SIDESTEP",
    );
    return true;
  }
  get finished() {
    return this.stage === "cleared" || this.stage === "overrun";
  }

  advance(input: PlayerInput) {
    if (this.frozen) return;
    this.elapsed += MOVEMENT_STEP;
    if (this.elapsed > this.warningUntil) this.warning = "";
    const player = this.graham;
    const { x, y, airTime } = player;
    if (this.kit.tick(MOVEMENT_STEP, !!input.sprint && !!(input.forward || input.strafe), !!input.aim))
      this.events.push("reload");
    applyMovement(player, { ...input, speed: this.kit.aim ? 0.72 : this.kit.sprint ? 1.35 : 1 }, MOVEMENT_STEP);
    if (airTime && !player.airTime) this.events.push("land");
    if (!player.airTime) this.steps += Math.hypot(player.x - x, player.y - y);
    if (this.steps > 2.3) {
      this.steps = 0;
      this.events.push("step");
    }
    if (this.defending && this.canReach(sites.relay, 3)) {
      this.relay += MOVEMENT_STEP;
      if (this.relay >= 6) {
        this.kit.armor = Math.max(this.kit.armor, 25);
        this.defending = false;
        this.award("side", 50);
        this.dispatch = "Relay online · enemies marked";
        this.events.push("reward");
      }
    }
    this.director();
    const cell = cityCell(player);
    for (const [id, zombie] of this.zombies) {
      const boss = id === EPSTEIN.id;
      const visible = hasLineOfSight(zombie, player);
      const kind = zombie.kind ?? (boss ? "boss" : "walker");
      if (this.special(zombie, kind, visible)) continue;
      if (visible && Math.hypot(player.x - zombie.x, player.y - zombie.y) <= (boss ? 1 : 0.8)) {
        if (this.elapsed >= zombie.nextAttackAt) {
          zombie.nextAttackAt = this.elapsed + 1;
          this.hurt(boss ? 7 : 5);
        }
        continue;
      }

      if (!visible && this.route?.cell !== cell) {
        this.route = { cell, distances: distancesFrom(player) };
      }
      const waypoint = visible ? player : chaseWaypoint(zombie, player, this.route!.distances);
      const dx = waypoint.x - zombie.x;
      const dy = waypoint.y - zombie.y;
      const step = Math.min(1, (monsters[kind].speed * MOVEMENT_STEP) / (Math.hypot(dx, dy) || 1));
      moveInCity(zombie, dx * step, dy * step);
      if (visible)
        for (const other of this.zombies.values()) {
          const dist = Math.hypot(zombie.x - other.x, zombie.y - other.y);
          if (other !== zombie && dist < 0.62)
            moveInCity(
              zombie,
              ((zombie.x - other.x || 0.1) * 0.013) / (dist || 0.1),
              ((zombie.y - other.y) * 0.013) / (dist || 0.1),
            );
        }
    }

    const boss = this.zombies.get(EPSTEIN.id);
    if (
      boss &&
      !boss.action &&
      !(boss.rest && boss.rest > this.elapsed) &&
      hasLineOfSight(boss, player) &&
      this.elapsed >= this.nextBossShotAt
    ) {
      const dx = player.x - boss.x;
      const dy = player.y - boss.y;
      const distance = Math.hypot(dx, dy) || 1;
      this.projectiles.push({ x: boss.x, y: boss.y, dx: dx / distance, dy: dy / distance });
      this.nextBossShotAt = this.elapsed + EPSTEIN.shotCooldown;
    }
    this.advanceProjectiles();
  }

  private advanceProjectiles() {
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const pool = this.pools[i];
      if (pool.until < this.elapsed) this.pools.splice(i, 1);
      else if (this.canReach(pool, 1.15)) this.hurt(4);
    }
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const shot = this.projectiles[i];
      shot.x += shot.dx * EPSTEIN.shotSpeed * MOVEMENT_STEP;
      shot.y += shot.dy * EPSTEIN.shotSpeed * MOVEMENT_STEP;
      if (tileAt(shot.x, shot.y) !== "0") {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (shot.acid) {
        shot.left = (shot.left ?? 0) - EPSTEIN.shotSpeed * MOVEMENT_STEP;
        if (shot.left > 0) continue;
        this.pools.push({ ...shot, until: this.elapsed + 3 });
        this.projectiles.splice(i, 1);
        continue;
      }
      if (this.canReach(shot, EPSTEIN.shotRadius + 0.18)) {
        this.projectiles.splice(i, 1);
        this.hurt(EPSTEIN.shotDamage);
      }
    }
  }

  fire() {
    if (!this.frozen && !this.kit.current.mag && !this.kit.current.reserve) {
      if (this.kit.weapons.has("pistol")) this.kit.select("pistol");
      else if ([...this.kit.weapons.values()].some((g) => g.mag || g.reserve)) this.switchWeapon();
      else {
        this.weaponPickups.delete("dropped-pistol");
        this.takeWeapon("pistol");
        this.dispatch = "Both weapons empty. Emergency pistol recovered.";
      }
    }
    if (this.frozen || this.elapsed + 1e-6 < this.nextShotAt || !this.kit.consume()) return;
    const p = this.graham,
      name = p.weaponType,
      w = weaponStats(name),
      blade = name === "lightsaber",
      buck = name === "shotgun";
    this.stats.shots++;
    this.nextShotAt = this.elapsed + w.cooldown;
    const targets = new Map<string, { z: Zombie; damage: number; head: boolean }>();
    const eye = EYE_HEIGHT + jumpHeight(p.airTime);
    for (const offset of buck ? [-3, -2, -1, 0, 1, 2, 3].map((i) => (i * w.spread) / 3) : [0]) {
      let nearest = w.range as number;
      let selected = "";
      const hits = [];
      for (const [id, z] of this.zombies) {
        const d = this.distanceTo(z),
          boss = id === EPSTEIN.id;
        const shape = monsters[z.kind ?? (boss ? "boss" : "walker")];
        const h = eye + Math.tan(p.pitch) * d;
        const angle = Math.abs(
          shortestAngle(Math.atan2(z.y - p.y, z.x - p.x) - p.angle - offset * (this.kit.aim ? 0.65 : 1)),
        );
        if (
          d >= nearest ||
          angle > (buck ? 0.01 : w.spread) + Math.atan((0.42 * shape.width) / Math.max(d, 0.2)) ||
          h < 0 ||
          h > 2.05 * shape.height ||
          !hasLineOfSight(p, z)
        )
          continue;
        if (!blade) {
          nearest = d;
          selected = id;
        }
        hits.push({ id, z, boss, head: !blade && h >= 1.72 * shape.height });
      }
      for (const { id, z, boss, head } of hits) {
        if (!blade && id !== selected) continue;
        const base = w.damage + (blade && this.kit.perks.has("blade") ? 3 : 0);
        const damage = base * (head ? (boss ? 1.3 : 2) : 1) * (boss && (z.rest ?? 0) > this.elapsed ? 1.5 : 1);
        targets.set(id, { z, damage: (targets.get(id)?.damage ?? 0) + damage, head });
      }
    }
    if (targets.size) this.stats.hits++;
    let kill = false,
      critical = false;
    for (const [id, { z, damage, head }] of targets) {
      z.health -= damage;
      if (head) {
        critical = true;
        this.stats.heads++;
        if (this.kit.perks.has("focus") && this.elapsed >= this.healAt) {
          p.health = Math.min(100, p.health + 4);
          this.healAt = this.elapsed + 3;
        }
      }
      if (z.health > 0) continue;
      kill = true;
      this.zombies.delete(id);
      p.kills++;
      this.streak = this.elapsed - this.lastKill < 5 ? Math.min(5, this.streak + 1) : 1;
      this.stats.best = Math.max(this.stats.best, this.streak);
      this.award("base", id === EPSTEIN.id ? EPSTEIN.points : ZOMBIE_POINTS);
      this.award(
        "skill",
        (head ? 5 : 0) + (this.streak - 1) * 2 + (this.previous && this.previous !== name ? 3 : 0),
      );
      this.previous = name;
      this.lastKill = this.elapsed;
      if (z.extra) continue;
      if (id === EPSTEIN.id) {
        this.projectiles.length = this.pools.length = this.patrol = 0;
        this.zombies.clear();
        if (this.endless) this.nextWave();
        else {
          this.warning = "";
          this.stage = "rescue";
          this.meghanLocated = true;
          this.dispatch = "Meghan: Graham, I’m here. Follow the green marker.";
        }
      } else {
        this.undeadRemaining--;
        this.inWave++;
        if (this.inWave === this.quota) {
          if (this.endless ? this.wave % 5 === 0 : !this.undeadRemaining) this.startBossFight();
          else this.nextWave();
        }
      }
    }
    return { hit: !!targets.size, kill, critical, weaponType: name };
  }
  private droppedAmmo = new Map<string, { mag: number; reserve: number }>();
  switchWeapon(direction = 1) {
    if (this.frozen) return;
    const { weapons, equippedSlot } = this.graham;
    this.kit.select(weapons[(equippedSlot + direction + weapons.length) % weapons.length]);
  }
  private takeWeapon(name: string) {
    const p = this.graham;
    if (this.twoSlots && !this.kit.weapons.has(name) && p.weapons.length === 2) {
      const old = p.weaponType;
      this.droppedAmmo.set(old, this.kit.current);
      this.kit.weapons.delete(old);
      this.weaponPickups.set("dropped-" + old, { ...this.dropPoint(), weaponType: old });
      p.weapons[p.equippedSlot] = name;
    }
    this.kit.give(name, this.droppedAmmo.get(name));
    this.droppedAmmo.delete(name);
  }
  private dropPoint() {
    const player = this.graham;
    for (const distance of [0.9, -0.9, 0.55, -0.55]) {
      const point = {
        x: player.x + Math.cos(player.angle) * distance,
        y: player.y + Math.sin(player.angle) * distance,
      };
      if (tileAt(point.x, point.y) === "0") return point;
    }
    return { x: player.x, y: player.y };
  }
  get interaction() {
    if (this.frozen) return;
    if (this.stage === "rescue" && this.canReach(MEGHAN, MEGHAN.rescueRadius)) {
      return {
        label: "Rescue Meghan",
        perform: () => {
          this.stage = "extract";
          this.patrol = 2;
          this.resupply();
          this.dispatch = "Meghan: I left supplies. Run south, then east to the van!";
        },
      };
    }
    if (this.stage === "extract" && this.canReach(ALLIES.aiden, NPC_RADIUS)) {
      return {
        label: "Leave with Aiden",
        perform: () => {
          this.award("finish", 100 + this.graham.health + Math.max(0, 30 - Math.floor(this.time / 10)));
          this.stage = "cleared";
        },
      };
    }

    if (!this.locker && this.canReach(sites.locker, 1.6))
      return {
        label: "Supplies + heal / alerts 2 enemies",
        perform: () => {
          if (this.locker) return;
          this.locker = true;
          this.resupply();
          this.patrol += 2;
          this.award("side", 30);
        },
      };
    if (!this.defending && this.relay < 6 && this.canReach(sites.relay, 1.6))
      return {
        label: "Radar + armor / defend 6s vs 2 enemies",
        perform: () => {
          if (this.defending || this.relay >= 6) return;
          this.defending = true;
          this.patrol += 2;
        },
      };
    for (const [id, ally] of Object.entries(ALLIES) as [Ally, (typeof ALLIES)[Ally]][]) {
      if (this.endless && (id === "aiden" || id === "louis")) continue;
      if (this.receivedAid.has(id) || !this.canReach(ally, NPC_RADIUS)) continue;
      return { label: `Talk to ${ally.name}`, perform: () => this.talkTo(id) };
    }

    let nearest: [string, Pickup] | undefined;
    let distance = PICKUP_RADIUS;
    for (const pickup of this.weaponPickups) {
      if (this.canReach(pickup[1], distance)) {
        nearest = pickup;
        distance = this.distanceTo(pickup[1]);
      }
    }
    if (nearest) {
      const [id, pickup] = nearest;
      return {
        label: `Pick up ${pickup.weaponType}`,
        perform: () => {
          if (!this.weaponPickups.has(id)) return;
          this.takeWeapon(pickup.weaponType);
          this.weaponPickups.delete(id);
        },
      };
    }
    if (this.wave > 1 && !this.spawned && this.stage === "horde")
      return {
        label: "Start wave",
        perform: () => {
          this.nextSpawnAt = this.elapsed;
        },
      };
  }

  private talkTo(id: Ally) {
    if (id === "doug" && this.graham.health === 100) {
      this.dispatch = "Doug: You’re good for now. Come back if you get hurt.";
      return;
    }
    this.receivedAid.add(id);
    switch (id) {
      case "ben":
        this.takeWeapon("shotgun");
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
    this.resupply();
    this.kit.armor = Math.max(this.kit.armor, this.difficulty === "Nightmare" ? 10 : 25);
    this.spawn("boss");
    if (this.endless) this.dispatch = "Elite wave · dodge the shots, punish the charge.";
  }
}
