import type { PracticeKit } from "./practice";
import { worlds, arenas, islandIndex } from "../../shared/worlds.js";
import { roomAt, rewards, boxes, type Supply } from "../../shared/interiors";
import { Kit, ammo, perks, type Perk } from "./kit";
import {
  districts,
  unlockTier,
  monsters,
  monsterSize,
  presets,
  sites,
  MAX_HEALTH,
  seedFor,
  type Kind,
  type Difficulty,
  type Mode,
} from "./rules";
import { HORDE_SIZE, MEGHAN } from "../../shared/campaign.js";
import { raycast, hasLineOfSight, moveInCity, tileAt } from "../../shared/cityMap.js";
import { EPSTEIN, ZOMBIE_POINTS } from "../../shared/enemies.js";
import {
  applyFlight,
  applyMovement,
  eyeHeight,
  jumpHeight,
  MOVEMENT_STEP,
  type PlayerInput,
} from "../../shared/movement.js";
import { WEAPONS, weaponStats } from "../../shared/weapons.js";
import { canPursue, chaseWaypoint, cityCell, distancesFrom } from "./zombieRoutes.js";
import { shortestAngle } from "./scenes/smoothPose.js";

const NPC_RADIUS = 1.35;

function upgradeRate(weapon: string) {
  return weapon === "laser" ? 0.15 : weapon === "lightsaber" ? 0.5 : 0.35;
}

export const ALLIES = {
  ben: { x: 8.5, y: 7.5, name: "Ben" },
  doug: { x: 8.5, y: 32.5, name: "Doug" },
  louis: { x: 25.5, y: 15.3, name: "Louis" },
  aiden: { x: 16.5, y: 34.5, name: "Aiden Regan" },
} as const;

const dockTeam = { ...ALLIES, ben: { ...ALLIES.ben, x: 8.5, y: 18.5 } };
type Ally = keyof typeof ALLIES;
type Point = { x: number; y: number };
type Zombie = Point & {
  elite?: boolean;
  health: number;
  kind?: Kind;
  called?: boolean;
  latched?: number;
  broken?: boolean;
  extra?: boolean;
  rest?: number;
  flinch?: number;
  action?: {
    attack?: "salvo" | "ram" | "pulse" | "hook" | "lunge" | "stingers";
    fan?: boolean;
    released?: boolean;
    repeat?: boolean;
    swipe?: boolean;
    elevation?: number;
    duration: number;
    at: number;
    dx: number;
    dy: number;
    distance: number;
  };
  nextAttackAt: number;
};
type Projectile = Point & { stinger?: boolean; height?: number; rise?: number; acid?: boolean; left?: number; dx: number; dy: number };

const fusionPatterns = [
  ["salvo", "ram", "pulse"],
  ["ram", "stingers", "salvo"],
  ["pulse", "hook", "ram", "stingers"],
  ["pulse", "lunge", "stingers", "hook", "ram", "salvo"],
] as const;
const fusionWarnings = {
  salvo: "SALVO · STRAFE", pulse: "PULSE · JUMP", ram: "CHARGE · SIDESTEP",
  hook: "HOOK · SIDESTEP", lunge: "LUNGE · DODGE", stingers: "STINGERS · FIND A GAP",
};

export const guardians = [
  { id: "zombie-warden", name: "WARDEN", health: 16, kind: "brute", hint: "Dodge the rush · jump the slam" },
  { id: "zombie-bloom", name: "BLOOM", health: 24, kind: "spitter", hint: "Dodge acid · jump stingers" },
  {
    id: "zombie-dredger",
    name: "DREDGER",
    health: 30,
    kind: "dredger",
    hint: "Sidestep the hook · jump the anchor",
  },
  {
    id: "zombie-mimic",
    name: "MIMIC",
    health: 32,
    kind: "mimic",
    hint: "Track the bright eyes · dodge lunges",
  },
  { id: EPSTEIN.id, name: "SIREN", health: EPSTEIN.health, kind: "boss", hint: "Dodge shots and charges" },
] as const;
export const missions = [
  { x: 8.5, y: 11.5, label: "Breaker" },
  { x: 8.5, y: 22.5, label: "Beacon" },
  { x: 8.5, y: 18.5, label: "Manifest" },
  { x: 16.5, y: 16.5, label: "Lockdown" },
  { x: 25.5, y: 8.5, label: "Tower A" },
];
export const operations = [
  [missions[0]],
  [missions[1]],
  [missions[2], { x: 24.5, y: 18.5, label: "Crane" }, { x: 35.5, y: 31.5, label: "Crew hatch" }],
  [missions[3], { x: 25.5, y: 7.5, label: "Server" }, { x: 32.5, y: 16.5, label: "Containment" }],
  [missions[4], { x: 9.5, y: 24.5, label: "Tower B" }, { x: 31.5, y: 33.5, label: "Tower C" }],
];
const reports = [
  ["Ben: The Warden sealed the gate after the first broadcast."],
  ["Doug: Growth feedin' off the signal. Bloom the source, no cap."],
  [
    "Sam: Helix shipped the cultures here. Power the crane.",
    "Sam: Container clear. Free the crew at the hatch.",
    "Crew: The Dredger was our crane operator. Watch his hook.",
  ],
  [
    "Louis: I salvaged a suit. Find me near containment.",
    "Meghan: I hid the evidence in that download. Cut the lock.",
    "Meghan: The Mimic copies what it sees. Watch for bright eyes.",
  ],
  [
    "Meghan: One tower down. I can hear you.",
    "Meghan: I cut the reserve line. One tower left.",
    "Meghan: The shield is down. Finish this.",
  ],
];
// Optional signal jobs use the same room coordinates as supplies and walls.
export const jobs = [
  { x: 12.5, y: 12.1, label: "Transmit evac codes", room: "POLICE", reward: "25 armor", seconds: 4 },
  { x: 21.5, y: 4.1, label: "Vent the ward", room: "HOSPITAL", reward: "40 HP", seconds: 5 },
  { x: 39.5, y: 20.5, label: "Secure freight", room: "CHECKPOINT", reward: "18 shock shots", seconds: 6 },
  { x: 30.5, y: 38.5, label: "Leak the evidence", room: "RADIO", reward: "100 BP", seconds: 5 },
  { x: 12.5, y: 38.5, label: "Jam the sentries", room: "BUNKER", reward: "Clear escape route", seconds: 6 },
];
export const deadDrops = [
  { x: 1.5, y: 16.5, hint: "Follow the street to the west wall." },
  { x: 19.5, y: 25.5, hint: "Search the lane east of the stalls, north of the shop." },
  { x: 30.5, y: 16.5, hint: "Look behind the east end of the central containers." },
  { x: 33.5, y: 25.5, hint: "Check the red corridor east of your arrival point." },
  { x: 48.5, y: 16.5, hint: "Head east from the towers to the last barricade." },
];
export function sirenPhase(hp: number) {
  return hp > 32 ? 1 : hp > 16 ? 2 : hp > 8 ? 3 : 4;
}
export class Campaign {
  // Session-only metadata, excluded from checkpoint serialization.
  #testFloor = 0;
  #loadout?: PracticeKit;
  get playtesting() {
    return this.#testFloor > 0;
  }

  static readonly maxTestWave = Math.floor((Number.MAX_SAFE_INTEGER - 10) / 4);

  static playtest(mode: Mode, floor: number, difficulty: Difficulty, arena = 0, twoSlots = false, seed?: number, loadout?: PracticeKit) {
    if (!Number.isSafeInteger(floor) || floor < 1 || floor > Campaign.maxTestWave ||
        (mode === "Campaign" && floor > districts.length)) throw new RangeError("Invalid playtest floor");
    const daily = mode === "Daily";
    const c = new Campaign(mode, daily ? "Standard" : difficulty, seed, !daily && twoSlots, 3, arena);
    c.#testFloor = floor;
    c.bloodPoints = 1000;
    if (c.endless) {
      c.wave = floor;
      c.undeadRemaining = c.quota;
      if (c.ruleIndex === 2) c.kit.armor = 25;
      c.dispatch = c.world.name + " · " + c.modifier;
    } else {
      c.startChapter(floor);
    }
    if (loadout) {
      c.#loadout = loadout;
      if (loadout.boss) {
        if (c.endless) throw new RangeError("Choose a campaign boss");
        // Open, walkable lanes facing east on each guardian's own map.
        const [x,y] = [[8.5,17.5],[3.5,9.5],[18.5,15.5],[25.5,15.5],[20.5,9.5]][floor-1];
        Object.assign(c.graham, {x,y,angle:0});
        c.spawned = c.inWave = c.quota;
        c.undeadRemaining -= c.quota;
        c.startBossFight();
        Object.assign(c.zombies.get(c.guardian.id)!, {x:x+6,y,nextAttackAt:1.25});
      }
      if (loadout.armor >= 0) c.kit.armor = loadout.armor;
      c.graham.suited = loadout.suit;
      for (const perk of loadout.perks) c.kit.perks.add(perk);
      c.graham.weapons.length = 0;
      c.kit.weapons.clear();
      for (const {name,rank,mod,loader,barrel} of loadout.weapons) {
        c.kit.give(name);
        if(rank) c.ranks.set(name,rank);
        if(loader) c.kit.loaders.add(name);
        if(barrel) c.kit.barrels.add(name);
        if(mod === "coolant" || mod === "piercer" || mod === "suppressor") c.mods.set(name,mod);
      }
      c.kit.select(loadout.weapons[0].name);
      c.kit.switching = 0;
    }
    return c;
  }

  startChapter(chapter: number) {
    this.wave = chapter;
    this.undeadRemaining = this.rules.groups.slice(chapter - 1).reduce((a, b) => a + b, 0);
    Object.assign(this.graham, { x: this.district.x, y: this.district.y });
    this.dispatch = this.district.brief;
  }

  retryPlaytest() {
    return Campaign.playtest(this.mode, this.#testFloor, this.difficulty, this.arena, this.twoSlots, this.seed, this.#loadout);
  }
  guardiansDown = 0;
  secrets = new Set<number>();
  tracking = "mission";
  jobsDone = new Set<number>();
  jobTime = 0;
  onJob = false;
  get job() {
    if (!this.endless && (this.stage === "horde" || this.stage === "boss") && !this.jobsDone.has(this.wave))
      return jobs[this.wave - 1];
  }
  escapeAt = 0;
  get destination() {
    if (this.stage === "rescue") return { ...MEGHAN, label: "Meghan" };
    if (this.stage === "extract") return { ...ALLIES.aiden, label: "Van" };
    if ((this.onJob || this.tracking === "job") && this.job) return this.job;
    if (this.tracking === "case" && this.deadDrop) return { ...this.deadDrop, label: "Hidden case" };
    if (this.tracking === "ally") {
      for (const [id, ally] of Object.entries(this.allies))
        if (this.activeAlly(id) && !this.receivedAid.has(id as Ally)) return { ...ally, label: ally.name };
    }
    return this.mission;
  }
  get deadDrop() {
    if (!this.endless && !this.secrets.has(this.wave)) return deadDrops[this.wave - 1];
  }
  intel = new Map<number, string>();
  task = 0;
  private powered = false;
  hold = 0;
  get mission() {
    if (this.endless || this.stage !== "horde") return;
    if (this.level === 1 && !this.powered) return missions[0];
    if (this.level === 2 && this.hold < 6) return missions[1];
    if (this.level >= 3) return operations[this.level - 1][this.task];
  }
  get guardian() {
    const boss = guardians[this.endless ? guardians.length - 1 : this.level - 1];
    return { ...boss, health: Math.round(boss.health * this.rules.toughness) };
  }
  private checkGuardian() {
    if (!this.endless && this.stage === "horde" && !this.left && !this.mission) this.startBossFight();
  }

  readonly graham = {
    x: 2.5,
    y: 7.5,
    angle: 0,
    pitch: 0,
    airTime: 0,
    altitude: 0,
    suited: false,
    health: MAX_HEALTH,
    weaponType: "pistol",
    weapons: ["pistol"],
    equippedSlot: 0,
    kills: 0,
    points: 0,
  };
  readonly zombies = new Map<string, Zombie>();
  readonly projectiles: Projectile[] = [];
  stage: "horde" | "boss" | "rescue" | "extract" | "cleared" | "overrun" = "horde";
  undeadRemaining = HORDE_SIZE;
  meghanLocated = false;
  dispatch = "Sam Elstad: Bank blood points and visit $ for weapons.";
  private elapsed = 0;
  private nextSpawnAt = 0.7;
  private spawned = 0;
  private nextShotAt = 0;
  private bladeUntil = 0;
  private combo = 0;
  private strike = 0;
  get phase() {
    return sirenPhase(this.zombies.get(EPSTEIN.id)?.health ?? EPSTEIN.health);
  }

  private receivedAid = new Set<Ally>();
  private route?: { cell: number; distances: Int16Array };

  readonly kit = new Kit(this.graham);
  readonly events: (
    | "siren-start"
    | "siren-lock"
    | "siren-salvo"
    | "siren-ram"
    | "siren-pulse"
    | "siren-shift"
    | "siren-fall"
    | "dredger-wind"
    | "mimic-wind"
    | "dredger-hit"
    | "mimic-hit"
    | "dredger-fall"
    | "mimic-fall"
    | "warden-entry"
    | "warden-wind"
    | "warden-smash"
    | "warden-rush"
    | "warden-fall"
    | "bloom-entry"
    | "bloom-wind"
    | "bloom-spit"
    | "bloom-fall"
    | "step"
    | "land"
    | "reload"
    | "danger"
    | "reward"
    | "shove"
    | "counter"
    | "miss"
    | "leech"
    | "stalker"
    | "crawler"
    | "swipe"
  )[] = [];
  readonly pools: (Point & { until: number })[] = [];
  readonly stats = { shots: 0, hits: 0, damage: 0, best: 0, heads: 0, base: 0, skill: 0, side: 0, finish: 0 };
  wave = 1;
  paused = false;
  offers: Perk[] = [];
  relay = 0;
  defending = false;
  warning = "";
  warningUntil = 0;
  private nextSpecial = 0;
  private immune = 0;
  private healAt = 0;
  laserHeat = 0;
  private coolAt = 0;
  get venting() {
    return this.elapsed < this.coolAt;
  }
  get firingLaser() {
    return (
      this.graham.weaponType === "laser" &&
      !this.sheltered &&
      !this.venting &&
      this.nextShotAt > this.elapsed &&
      !this.kit.switching
    );
  }
  get level() {
    return Math.min(this.endless ? 3 : districts.length, this.wave);
  }
  private arena = 0;
  get mapIndex() {
    return this.endless ? this.arena : this.level - 1;
  }
  get allies() {
    return this.endless && this.arena === 2 ? dockTeam : ALLIES;
  }
  get world() {
    return arenas[this.mapIndex];
  }
  get district() {
    return districts[this.level - 1];
  }
  get tier() {
    if (this.playtesting) return 3;
    return this.endless ? this.level : Math.min(3, Math.max(this.level, this.savedTier));
  }
  get left() {
    return this.quota - this.inWave;
  }
  activeAlly(id: string) {
    if (this.stage === "extract") return id === "aiden";
    if (this.stage !== "horde" && this.stage !== "boss") return false;
    return (
      id === (this.endless ? ["ben", "doug", "louis"] : ["ben", "doug", "", "louis", ""])[this.level - 1]
    );
  }
  activeSite(name: string) {
    return name === "relay" && this.level >= 2 && this.relay < 6;
  }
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
  private get ruleIndex() {
    if (!this.endless) return -1;
    if (this.mode === "Daily") return Math.abs(this.seed) % 3;
    const chapter = Math.floor((this.wave - 1) / 3);
    if (chapter < 3) return chapter;
    const event = (chapter + (Math.abs(this.seed) % 5)) % 6;
    // Pursuit is permanent, so later rolls bring a runner stampede instead.
    return event === 1 ? 3 : event;
  }
  get modifier() {
    return (
      [
        "Blood rush · double drops",
        this.mode === "Survival" ? "Pursuit · permanent speed boost" : "Pursuit · faster enemies",
        "Reinforced · extra armor",
        "Stampede · extra runners",
        "Iron tide · extra armor carriers",
        "Rationing · half wave healing",
      ][this.ruleIndex] ?? ""
    );
  }
  // Survival includes the island. Keep the pursuit bonus after its first
  // appearance so switching modifiers never slows down a later wave.
  get pursuitSpeed() {
    if (this.mode !== "Survival") return this.ruleIndex === 1 ? 1.18 : 1;
    const n = this.pressure;
    return (1 + n / (20 + n)) * (this.wave >= 4 ? 1.18 : 1);
  }
  get activeLimit() {
    return this.rules.cap + Math.min(12, this.survivalSteps);
  }
  private get pressure() {
    // Ease players through the first boss, then apply the full increase per wave.
    return Math.min(5, this.survivalSteps) / 6 + Math.max(0, this.survivalSteps - 5);
  }
  private get survivalSteps() {
    return this.mode === "Survival" ? this.wave - 1 : 0;
  }
  get quota() {
    if (!this.endless) return this.rules.groups[this.wave - 1];
    const count = 4 + this.wave * 2 + (this.difficulty === "Nightmare" ? 3 : 0);
    return this.mode === "Daily" ? Math.min(30, count) : count;
  }
  constructor(
    readonly mode: Mode = "Campaign",
    readonly difficulty: Difficulty = "Story",
    readonly seed = seedFor(mode),
    readonly twoSlots = false,
    private readonly savedTier = 1,
    arena = 0,
  ) {
    if (this.endless) {
      this.arena =
        mode === "Daily"
          ? Math.abs(seed + 3) % worlds.length
          : Number.isInteger(arena) && arenas[arena]
            ? arena
            : 0;
      const { x, y } = this.island ? { x: 3.5, y: 29.5 } : districts[this.arena];
      Object.assign(this.graham, { x, y });
    }
    this.randomState = seed;
    if (this.ruleIndex === 2) this.kit.armor = 25;
    this.undeadRemaining = this.endless ? this.quota : this.rules.groups.reduce((a, b) => a + b, 0);
    this.dispatch = this.endless
      ? this.world.name + " · " + this.modifier
      : "Sam Elstad: " + this.district.brief;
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
    return this.shopping || this.finished || this.paused || !!this.offers.length;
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
        (p !== "medic" || this.graham.health < MAX_HEALTH) &&
        (p !== "armor" || this.kit.armor < 35) &&
        (p !== "stock" || this.graham.weapons.some((w) => Number.isFinite(ammo[w][1]))) &&
        ((p !== "swap" && p !== "stock") || this.kit.weapons.size > 1),
    );
    while (options.length && this.offers.length < 3)
      this.offers.push(...options.splice(Math.floor(this.roll() * options.length), 1));
  }
  get island() {
    return this.mode === "Survival" && this.arena === islandIndex;
  }
  get canEvacuate() {
    return (
      this.mode === "Survival" &&
      !this.island &&
      this.wave > 1 &&
      (this.wave - 1) % 5 === 0 &&
      !!this.offers.length &&
      !this.finished
    );
  }
  evacuate() {
    if (!this.canEvacuate) return false;
    this.offers = [];
    this.award("finish", (this.wave - 1) * 20);
    this.stage = "cleared";
    return true;
  }
  choose(p?: Perk) {
    if (!this.offers.length || (p && !this.offers.includes(p))) return;
    if (p === "armor") this.kit.armor = Math.max(this.kit.armor, 35);
    else if (p === "medic") this.graham.health = Math.min(MAX_HEALTH, this.graham.health + 45);
    else if (p === "credit") this.bloodPoints += 60;
    else if (p) this.kit.perks.add(p);
    this.offers = [];
  }
  private resupply() {
    for (const [name, gun] of this.kit.weapons)
      gun.reserve += ammo[name][0] * (this.kit.perks.has("stock") ? 2 : 1);
    this.graham.health = Math.min(
      MAX_HEALTH,
      this.graham.health +
        Math.ceil((this.difficulty === "Nightmare" ? 12 : 35) * (this.ruleIndex === 5 ? 0.5 : 1)),
    );
    this.events.push("reward");
  }
  reload() {
    if (!this.frozen && this.kit.reload()) this.events.push("reload");
  }
  private alert(
    message: string,
    seconds = 1,
    cue: "dredger-wind" | "mimic-wind" | "danger" | "siren-lock" | "warden-wind" | "bloom-wind" = "danger",
  ) {
    if (this.warningUntil > this.elapsed && message.endsWith("GATE")) return;
    this.warning = message;
    this.warningUntil = this.elapsed + seconds;
    this.events.push(cue);
  }
  private pushAt = 0;
  private swipeAt = 0;
  private damageUntil = 0;
  private damageAngle = 0;
  private damageLabel = "";
  get clock() {
    return this.elapsed;
  }
  get pushWait() {
    return Math.max(0, this.pushAt - this.elapsed);
  }
  get damageCue() {
    if (this.damageUntil <= this.elapsed) return;
    return { angle: shortestAngle(this.damageAngle - this.graham.angle), label: this.damageLabel };
  }
  private inFront(z: Point) {
    return (
      Math.abs(shortestAngle(Math.atan2(z.y - this.graham.y, z.x - this.graham.x) - this.graham.angle)) < 1.05
    );
  }
  get threat() {
    if (this.sheltered) return;
    let first: Zombie | undefined;
    for (const z of this.zombies.values()) {
      if (z.latched)
        return {
          angle: 0,
          progress: Math.min(1, 1 - (z.latched - this.elapsed) / 2),
          counter: false,
          hint: "SHOVE",
        };
      if (z.action && (!first || z.action.at < first.action!.at)) first = z;
    }
    const a = first?.action;
    if (!first || !a) return;
    const left = a.at - this.elapsed;
    const pushable =
      !first.elite && first.kind !== "boss" && this.inFront(first) && this.canReach(first, 2.1);
    return {
      angle: shortestAngle(Math.atan2(first.y - this.graham.y, first.x - this.graham.x) - this.graham.angle),
      progress: Math.min(1, 1 - left / a.duration),
      counter: left > 0 && left <= 0.22 && pushable && !this.pushWait,
      hint:
        a.fan || a.attack === "stingers" ? "STINGERS · FIND A GAP" :
        a.attack === "hook" ? "SIDESTEP HOOK" : a.attack === "lunge" ? "DODGE LUNGE" :
        a.elevation !== undefined ? "AIR SHOT · DASH" : first.kind === "howler" && !a.swipe
          ? "STOP HOWL"
          : first.kind === "dredger"
            ? a.distance > 3
              ? "SIDESTEP HOOK"
              : left > 0.42
                ? "ANCHOR · READY"
                : "JUMP NOW"
            : first.kind === "mimic"
              ? "DODGE LUNGE"
              : a.attack === "pulse"
                ? left > 0.42
                  ? "PULSE · GET READY"
                  : "JUMP NOW"
                : a.attack === "salvo"
                  ? "STRAFE · SALVO"
                  : pushable && !this.pushWait
                    ? "SHOVE"
                    : a.swipe
                      ? "BACK AWAY"
                      : first.kind === "brute"
                        ? first.elite && a.distance > 2.25
                          ? "SIDESTEP"
                          : "JUMP SLAM"
                        : first.kind === "spitter"
                          ? "MOVE · ACID"
                          : "SIDESTEP",
    };
  }
  private interrupt(z: Zombie, seconds: number) {
    z.action = undefined;
    z.latched = undefined;
    z.flinch = this.elapsed + 0.24;
    z.rest = this.elapsed + seconds;
    z.nextAttackAt = z.rest + 0.12;
  }
  shove() {
    if (this.sheltered || this.frozen || this.pushWait) return false;
    let count = 0,
      perfect = false;
    for (const [id, z] of this.zombies) {
      if (z.elite || id === EPSTEIN.id || (!z.latched && !this.inFront(z)) || !this.canReach(z, 2.1))
        continue;
      const left = (z.action?.at ?? 0) - this.elapsed;
      const counter = left > 0 && left <= 0.22;
      perfect ||= counter;
      const angle = Math.atan2(z.y - this.graham.y, z.x - this.graham.x);
      this.interrupt(z, (counter ? 1.7 : 0.72) * (this.kit.perks.has("stun") ? 2 : 1));
      const force = z.kind === "brute" ? 0.045 : 0.105;
      for (let i = 0; i < (counter ? 16 : 10); i++)
        moveInCity(z, Math.cos(angle) * force, Math.sin(angle) * force, this.world.enemies);
      count++;
    }
    if (this.graham.weaponType === "lightsaber") {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const shot = this.projectiles[i];
        if (
          this.inFront(shot) &&
          this.canReach(shot, 1.8) &&
          (this.graham.x - shot.x) * shot.dx + (this.graham.y - shot.y) * shot.dy > 0
        ) {
          this.projectiles.splice(i, 1);
          perfect = true;
          if (this.shock < 30) this.shock++;
        }
      }
    }
    if (perfect && this.kit.perks.has("riposte")) this.graham.health = Math.min(MAX_HEALTH, this.graham.health + 8);
    this.pushAt = this.elapsed + (perfect ? 0.65 : 1.8) * (this.kit.perks.has("boxer") ? 0.5 : 1);
    this.warning = "";
    this.feedback(
      perfect
        ? count
          ? "COUNTER · STUNNED"
          : "PARRY · SLUG CAUGHT"
        : count
          ? "SHOVED ×" + count
          : "SHOVE · OUT OF REACH",
    );
    this.events.push(perfect ? "counter" : count ? "shove" : "miss");
    return true;
  }
  private hurt(n: number, source: Point) {
    if (this.sheltered || this.elapsed < this.immune || this.finished) return;
    this.immune = this.elapsed + (this.kit.perks.has("guard") ? 1.15 : 0.72);
    const damage = n * this.rules.hurt * (1 + 0.06 * this.pressure);
    const raw = Math.ceil(Math.max(5, damage) * (this.kit.perks.has("grit") ? 0.8 : 1)),
      absorbed = Math.min(this.kit.armor, raw);
    if (this.graham.health > 25 && this.graham.health - raw + absorbed <= 25)
      this.dispatch = "Sam: Critical! Follow the green arrow for a trauma kit.";
    this.damageUntil = this.elapsed + 0.65;
    this.damageAngle = Math.atan2(source.y - this.graham.y, source.x - this.graham.x);
    this.damageLabel =
      (absorbed ? "−" + absorbed + " ARMOR " : "") + (raw > absorbed ? "−" + (raw - absorbed) + " HP" : "");
    this.lastHit =
      ("kind" in source && typeof source.kind === "string"
        ? source.kind.toUpperCase()
        : "until" in source
          ? "ACID"
          : "dx" in source
            ? "PROJECTILE"
            : "INFECTED") +
      " · " +
      this.damageLabel;
    this.kit.armor -= absorbed;
    this.stats.damage += Math.min(this.graham.health, raw - absorbed);
    this.graham.health = Math.max(0, this.graham.health - raw + absorbed);
    if (!this.graham.health) this.stage = "overrun";
  }
  private gate(heading?: number) {
    const distances = distancesFrom(this.graham, this.sheltered ? this.world.grid : this.world.enemies);
    const others = Array.from(this.zombies.values());
    const crowded = (p: Point) => others.some((z) => Math.hypot(z.x - p.x, z.y - p.y) < 1.4);
    const cost = (p: Point) => distances[cityCell(p)] + (crowded(p) ? 10 : 0);
    const gates = this.world.gates
      .map((g) => ({ x: g.x + 0.5 + g.dx * 0.78, y: g.y + 0.5 + g.dy * 0.78 }))
      .filter((p) => this.distanceTo(p) >= 4)
      .filter((p) => distances[cityCell(p)] >= 0)
      .sort((a, b) => cost(a) - cost(b));
    // In outlying streets, approach from around a corner instead of crossing the entire map.
    if (!this.sheltered && (!gates.length || distances[cityCell(gates[0])] > 12 || others.length > 0)) {
      const width = this.world.grid[0].length;
      const corners: Point[] = [];
      for (let i = 0; i < distances.length; i++) {
        if (distances[i] < 7 || distances[i] > 10) continue;
        const p = { x: (i % width) + 0.5, y: Math.floor(i / width) + 0.5 };
        if (this.distanceTo(p) >= 5 && !crowded(p) && !hasLineOfSight(p, this.graham, this.world.grid))
          corners.push(p);
      }
      if (corners.length) {
        // Prefer entrances on the opposite side of the player from the current pack.
        const bearing = (p: Point) => Math.atan2(p.y - this.graham.y, p.x - this.graham.x);
        const bearings = others.map(bearing);
        const ranked = corners.map((point) => {
          const angle = bearing(point);
          const gap = Math.min(Math.PI, ...bearings.map((b) => Math.abs(shortestAngle(angle - b))));
          const ahead = heading === undefined ? 0 : 2 * Math.cos(angle - heading);
          return { point, score: gap + ahead };
        });
        ranked.sort((a, b) => b.score - a.score);
        return ranked[Math.floor(this.roll() * Math.min(5, ranked.length))].point;
      }
    }
    if (!gates.length) {
      const cell = distances.findIndex((d) => d >= 5);
      if (cell >= 0)
        return {
          x: (cell % this.world.grid[0].length) + 0.5,
          y: Math.floor(cell / this.world.grid[0].length) + 0.5,
        };
      throw Error("No walkable spawn in " + this.world.name);
    }
    const choices = gates.filter((p) => cost(p) <= cost(gates[0]) + 4).slice(0, 3);
    return choices[Math.floor(this.roll() * choices.length)];
  }
  private spawn(kind: Kind, extra = false, elite = false, heading?: number) {
    const point = this.gate(heading);
    const id = elite ? this.guardian.id : kind === "boss" ? EPSTEIN.id : "zombie-" + ++this.sequence;
    this.zombies.set(id, {
      ...point,
      kind,
      extra,
      elite,
      health: elite ? this.guardian.health : monsters[kind].hp * this.rules.toughness * (1 + 0.09 * this.pressure),
      nextAttackAt: this.elapsed + 1,
    });
    if ((!elite || kind === "boss") && hasLineOfSight(point, this.graham, this.world.grid))
      this.alert(kind.toUpperCase() + " AT THE GATE");
  }
  private nextWave() {
    this.lastKill = -10;
    this.wave++;
    if (this.mode === "Survival" && this.ruleIndex === 2) this.kit.armor = Math.max(25, this.kit.armor);
    this.combo = this.bladeUntil = this.noiseUntil = 0;
    this.tracking = "mission";
    this.onJob = false;
    this.jobTime = 0;
    this.task = 0;
    this.inWave = 0;
    this.spawned = 0;
    this.stage = "horde";
    if (this.endless) this.undeadRemaining = this.quota;
    this.resupply();
    this.nextSpawnAt = this.elapsed + 2;
    if (!this.endless) {
      const { x, y } = this.district;
      this.burstTicks = 0;
      Object.assign(this.graham, { x, y, angle: 0, pitch: 0, airTime: 0, altitude: 0 });
      this.route = undefined;
      this.searched.clear();
      this.zombies.clear();
      this.projectiles.length = this.pools.length = this.patrol = 0;
      this.defending = false;
      this.laserHeat = this.coolAt = this.nextShotAt = this.pushAt = 0;
      this.warning = this.feedbackText = "";
      this.damageUntil = 0;
      this.nextSpawnAt = this.elapsed + 2;
      this.bloodPoints += this.bloodDrops.reduce((sum, b) => sum + b.value, 0);
      this.bloodDrops.length = 0;
    }
    this.dispatch = this.endless
      ? "Wave " + this.wave + " incoming. Reload or interact to start early."
      : this.district.brief;
    this.offer();
  }
  readonly mods = new Map<string, "piercer" | "suppressor" | "coolant">();
  lastHit = "";
  private noiseUntil = 0;
  private noiseRadius = 0;
  get encounter() {
    if (this.stage !== "horde") return this.stage;
    if (!this.left) return "preparation";
    if (this.sheltered || (this.graham.health < 30 && this.zombies.size >= 3)) return "recovery";
    if (this.defending || this.patrol || this.zombies.size >= 5) return "assault";
    if (this.zombies.size) return "combat";
    return this.nextSpawnAt - this.elapsed < 1 ? "tension" : "exploration";
  }
  private director(heading?: number) {
    if (this.zombies.size >= this.activeLimit) return;
    if (this.patrol > 0 && this.elapsed >= this.lastSpawn + 0.5) {
      this.spawn(this.patrol % 2 ? "walker" : "runner", true, false, heading);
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
    if (this.endless && !this.spawned && this.wave > 1)
      this.dispatch = "Sam: Wave " + this.wave + " is here. Watch the gates.";
    const i = ++this.spawned;
    const tier = this.wave + (this.difficulty === "Nightmare" ? 1 : 0);
    let kind: Kind = "walker";
    if (this.difficulty !== "Story" || this.endless) {
      if (i % 3 === 0) kind = "runner";
      if (tier >= 2 && i % 4 === 0) kind = "spitter";
      if (tier >= 3 && i % 5 === 0) kind = "brute";
      if (tier > 3 && i % 2 === 0 && kind === "walker") kind = this.roll() < 0.5 ? "spitter" : "runner";
      if (tier >= 2 && i === 5) kind = "plated";
      if (tier >= 3 && i === 7) kind = "volatile";
      if (tier >= 4 && i === 3) kind = "howler";
      if (tier >= 2 && i === 2) kind = "crawler";
      if (tier >= 3 && i === 6) kind = "stalker";
      if (tier >= 4 && i === 9) kind = "leech";
    }
    if (this.ruleIndex === 3 && kind === "walker") kind = "runner";
    if (this.ruleIndex === 4 && kind === "walker") kind = "plated";
    this.spawn(kind);
    if (i === 3 && this.difficulty !== "Story" && this.zombies.size < this.activeLimit)
      this.spawn(this.difficulty === "Nightmare" ? "runner" : "walker", true, false, heading);
    this.lastSpawn = this.elapsed;
    this.nextSpawnAt =
      this.elapsed +
      (this.mode === "Survival"
        ? 0.22 + (this.difficulty === "Nightmare" ? 0.68 : 0.78) / (1 + 0.2 * (this.wave - 1))
        : Math.max(0.6, 1.1 - 0.1 * tier)) +
      (this.encounter === "recovery"
        ? this.kit.armor
          ? 0.55
          : 1.1
        : this.encounter === "assault" && !this.kit.current.mag
          ? 0.35
          : this.elapsed < this.noiseUntil && this.noiseRadius >= 12
            ? -0.12
            : 0);
  }
  private fireStingers(z: Zombie, a: NonNullable<Zombie["action"]>, dense: boolean) {
    // Leave a lane down the middle on alternate fans. Aim is fixed at windup.
    const count = dense ? 9 : 7;
    const gap = this.strike % 4 === 0;
    const aim = Math.atan2(a.dy, a.dx);
    for (let i = 0; i < count; i++) {
      const lane = i - (count - 1) / 2;
      if (gap && !lane) continue;
      const angle = aim + lane * (dense ? 0.23 : 0.29);
      this.projectiles.push({ x: z.x, y: z.y, dx: Math.cos(angle), dy: Math.sin(angle), stinger: true });
    }
  }

  private pull(z: Zombie, a: NonNullable<Zombie["action"]>, visible: boolean, d: number) {
    const p = this.graham;
    if (!visible || d >= 9 || this.sheltered ||
        Math.abs((p.x - z.x) * a.dy - (p.y - z.y) * a.dx) >= 0.75 ||
        (p.x - z.x) * a.dx + (p.y - z.y) * a.dy <= 0) return;
    this.hurt(8, z);
    for (let i = 0; i < 32 && this.distanceTo(z) > 1.4; i++)
      moveInCity(p, -a.dx * 0.14, -a.dy * 0.14, this.world.grid);
  }

  private sirenAttack(z: Zombie, visible: boolean, d: number) {
    const t = this.elapsed,
      a = z.action,
      phase = sirenPhase(z.health);
    if (a?.attack) {
      if (t < a.at) return true;
      if (!a.released) {
        a.released = true;
        if (a.attack === "hook") {
          this.events.push("dredger-hit");
          this.pull(z, a, visible, d);
        } else if (a.attack === "lunge") this.events.push("mimic-hit");
        else if (a.attack === "stingers") {
          this.events.push("bloom-spit");
          this.fireStingers(z, a, phase >= 3);
        } else this.events.push(`siren-${a.attack}`);
        if (a.attack === "salvo" || (phase === 4 && a.attack === "pulse")) {
          const aim = Math.atan2(a.dy, a.dx);
          for (const offset of phase === 4 ? [-0.65, -0.34, 0.34, 0.65] : [-0.36, 0, 0.36])
            this.projectiles.push({ x: z.x, y: z.y, dx: Math.cos(aim + offset), dy: Math.sin(aim + offset) });
        }
        if (a.attack === "pulse" && visible && d < 8 && !this.airborne()) this.hurt(15, z);
      }
      if ((a.attack === "ram" || a.attack === "lunge") && t < a.at + 0.52) {
        const { x, y } = z;
        const speed = a.attack === "lunge" ? 0.22 : 0.155;
        moveInCity(z, a.dx * speed, a.dy * speed, this.world.enemies);
        if (visible && !this.airborne() && d < 1) this.hurt(17, z);
        else if (Math.hypot(x - z.x, y - z.y) > 0.13) return true;
      }
      z.action = undefined;
      z.rest = t + 0.58;
      z.nextAttackAt = t + (phase === 4 ? 0.95 : phase === 3 ? 1.21 : 1.6);
      return true;
    }
    if ((z.rest ?? 0) > t) return true;
    if (!visible || d > 10 || t < z.nextAttackAt) return false;
    const sequence = fusionPatterns[phase - 1];
    let attack = sequence[this.strike++ % sequence.length];
    if (d >= 8 && attack !== "stingers") attack = "salvo";
    const duration = attack === "pulse" ? 1 : attack === "hook" ? 0.94 :
      attack === "ram" || attack === "stingers" ? 0.78 : 0.64;
    z.action = {
      attack,
      duration,
      at: t + duration,
      distance: d,
      dx: (this.graham.x - z.x) / (d || 1),
      dy: (this.graham.y - z.y) / (d || 1),
    };
    this.alert(
      fusionWarnings[attack], duration,
      attack === "hook" ? "dredger-wind" : attack === "lunge" ? "mimic-wind" :
        attack === "stingers" ? "bloom-wind" : attack === "ram" ? "warden-wind" : "siren-lock",
    );
    return true;
  }
  private special(z: Zombie, kind: Kind, visible: boolean) {
    const t = this.elapsed,
      d = this.distanceTo(z);
    // Lock all three axes at windup so a pilot can juke the incoming shot.
    if (z.action?.elevation !== undefined) {
      const a = z.action;
      if (t < a.at) return true;
      if (visible) {
        this.projectiles.push({ x: z.x, y: z.y, dx: a.dx, dy: a.dy, height: 1.15, rise: a.elevation });
        this.events.push("swipe");
      }
      z.action = undefined;
      z.rest = t + 0.35;
      z.nextAttackAt = t + 1.6;
      return true;
    }
    if (!z.latched && !z.action && visible && this.graham.altitude > 1.05 && d < 11 &&
        t >= z.nextAttackAt && t >= this.nextSpecial && t >= (z.rest ?? 0)) {
      const height = this.graham.altitude;
      const length = Math.hypot(d, height);
      const duration = 0.7;
      z.action = {
        duration, at: t + duration, distance: d, elevation: height / length,
        dx: (this.graham.x - z.x) / length, dy: (this.graham.y - z.y) / length,
      };
      this.nextSpecial = t + 0.85;
      this.alert("AIR SHOT · CHANGE ALTITUDE", duration, "danger");
      return true;
    }
    if (z.latched) {
      if (!visible || d > 1.55 || this.airborne() || t >= z.latched) {
        if (visible && d <= 1.55 && !this.airborne() && t >= z.latched) this.hurt(17, z);
        this.interrupt(z, 0.9);
      } else {
        if (d > 0.72)
          moveInCity(z, (this.graham.x - z.x) * 0.13, (this.graham.y - z.y) * 0.13, this.world.enemies);
      }
      return true;
    }
    if (kind === "dredger" || kind === "mimic") {
      const a = z.action,
        heavy = kind === "dredger",
        rage = z.health <= this.guardian.health / 2;
      if (!a) {
        if ((z.rest ?? 0) > t) return true;
        if (!visible || d > 8 || t < z.nextAttackAt) return false;
        const duration = (heavy ? 0.94 : 0.7) - (rage ? 0.12 : 0);
        z.action = {
          dx: (this.graham.x - z.x) / (d || 1),
          dy: (this.graham.y - z.y) / (d || 1),
          distance: d,
          duration,
          at: t + duration,
        };
        this.alert(
          heavy ? (d > 3 ? "HOOK · SIDESTEP" : "ANCHOR · JUMP") : "LUNGE · SIDESTEP",
          duration,
          heavy ? "dredger-wind" : "mimic-wind",
        );
        return true;
      }
      if (t < a.at) return true;
      if (!a.released) this.events.push(heavy ? "dredger-hit" : "mimic-hit");
      a.released = true;
      if (heavy) {
        if (a.distance <= 3) {
          if (visible && d < 3.2 && !this.airborne()) this.hurt(20, z);
        } else this.pull(z, a, visible, d);
      } else if (t < a.at + 0.55) {
        if (d < 1.15 && visible && !this.airborne()) this.hurt(13, z);
        else {
          moveInCity(z, a.dx * 0.21, a.dy * 0.21, this.world.enemies);
          return true;
        }
      }
      z.action = undefined;
      z.rest = t + (rage ? 0.4 : 0.75);
      z.nextAttackAt = t + (rage ? 0.85 : 1.45);
      return true;
    }
    if (kind === "howler" && !z.called) {
      if (z.action && !z.action.swipe) {
        if (t < z.action.at) return true;
        if (visible && d < 10) {
          this.patrol += 2;
          this.events.push("danger");
          this.feedback("HOWL · Reinforcements");
        }
        z.called = true;
        z.action = undefined;
        z.rest = t + 0.8;
        return true;
      }
      if (!z.action && visible && d < 8 && t >= z.nextAttackAt && t >= this.nextSpecial) {
        this.nextSpecial = t + 1.8;
        z.action = {
          duration: 1.55,
          at: t + 1.55,
          distance: d,
          dx: (this.graham.x - z.x) / (d || 1),
          dy: (this.graham.y - z.y) / (d || 1),
        };
        this.alert("HOWLER · SHOOT OR BREAK SIGHT", 1.55);
        return true;
      }
    }
    if (kind === "boss") return this.sirenAttack(z, visible, d);
    const rush = z.elite && kind === "brute" && (z.action?.distance ?? d) > 2.25;
    if (rush) kind = "runner";
    if (z.action) {
      const a = z.action;
      if (t < a.at) return true;
      if (z.elite && !a.released) {
        a.released = true;
        this.events.push(
          kind === "spitter" ? "bloom-spit" : rush && !a.swipe ? "warden-rush" : "warden-smash",
        );
      }
      if (a.swipe) {
        const facing = (this.graham.x - z.x) * a.dx + (this.graham.y - z.y) * a.dy;
        if (visible && !this.airborne() && d < 1.38 && (d < 0.12 || facing > d * 0.45)) {
          if (kind === "leech") {
            z.latched = t + 2;
            this.pushAt = t;
            this.feedback("LEECH · SHOVE OR JUMP");
          } else this.hurt(kind === "stalker" ? 11 : 7, z);
        } else {
          this.feedback("DODGED");
          this.events.push("miss");
        }
        z.action = undefined;
        z.rest = t + 0.48;
        z.nextAttackAt = t + 0.82;
        return true;
      }
      if (kind === "spitter") {
        if (a.fan) this.fireStingers(z, a, z.health <= this.guardian.health / 2);
        else for (const angle of z.elite ? (z.health <= this.guardian.health / 2 ? [-0.6, -0.3, 0, 0.3, 0.6] : [-0.35, 0, 0.35]) : [0]) {
          const c = Math.cos(angle),
            s = Math.sin(angle);
          this.projectiles.push({
            x: z.x,
            y: z.y,
            dx: a.dx * c - a.dy * s,
            dy: a.dy * c + a.dx * s,
            acid: true,
            left: a.distance,
          });
        }
      } else if (kind === "brute") {
        if (visible && !this.airborne() && d < 2.25) this.hurt(27, z);
        else this.feedback("SLAM EVADED");
        if (z.elite && z.health <= this.guardian.health / 2 && !a.repeat) {
          z.action = { ...a, repeat: true, duration: 0.76, at: t + 0.76, released: false };
          this.alert("DOUBLE SLAM · JUMP AGAIN", 0.76, "warden-wind");
          return true;
        }
      } else if (t < a.at + 0.55) {
        const x = z.x,
          y = z.y;
        const speed = rush && z.health <= this.guardian.health / 2 ? 0.175 : 0.14;
        moveInCity(z, a.dx * speed, a.dy * speed, this.world.enemies);
        if (visible && !this.airborne() && d < 0.95) {
          this.hurt(12, z);
        } else if (Math.hypot(x - z.x, y - z.y) > 0.12) return true;
      }
      z.action = undefined;
      z.rest = t + (z.elite && kind === "spitter" ? 0.38 : 1.1);
      z.nextAttackAt = t + (z.elite && kind === "brute" ? 1.95 : 2.7);
      return true;
    }
    if ((z.rest ?? 0) > t) return true;
    const range = rush ? 7 : kind === "runner" ? 5 : kind === "spitter" ? 9 : kind === "brute" ? 2 : 0;
    if (!range || !visible || d > range || t < z.nextAttackAt || t < this.nextSpecial) return false;
    this.nextSpecial = t + 1.3;
    const fan = !!z.elite && kind === "spitter" && ++this.strike % 2 === 0;
    z.action = {
      fan,
      duration: 0.85,
      at: t + 0.85,
      dx: (this.graham.x - z.x) / (d || 1),
      dy: (this.graham.y - z.y) / (d || 1),
      distance: d,
    };
    this.alert(
      fan ? fusionWarnings.stingers : kind === "brute" ? "SLAM · BACK AWAY" : kind === "spitter" ? "ACID · MOVE" : "RUSH · SIDESTEP",
      1,
      z.elite ? (kind === "spitter" ? "bloom-wind" : "warden-wind") : "danger",
    );
    return true;
  }
  get finished() {
    return this.stage === "cleared" || this.stage === "overrun";
  }

  private burstX = 0;
  private burstY = 0;
  private burstTicks = 0;
  private dashAt = 0;
  private jumpHeld = false;

  get validMobility() {
    return Number.isInteger(this.burstTicks) && this.burstTicks >= 0 && this.burstTicks <= 18 &&
      Math.hypot(this.burstX, this.burstY) <= 0.22 && this.dashAt >= 0 && this.dashAt <= this.elapsed + 1.61;
  }

  get canDash() {
    return (this.graham.airTime > 0 || this.graham.altitude > 0) &&
      this.elapsed >= this.dashAt && this.kit.stamina >= 1;
  }

  private mobility(input: PlayerInput) {
    const press = input.jump && !this.jumpHeld;
    this.jumpHeld = !!input.jump;
    const p = this.graham;
    const leap = !p.suited && !p.airTime && this.kit.sprint && input.forward > 0 && this.kit.stamina >= 0.5;
    if (press && (this.canDash || leap)) {
      const direction = p.angle + (input.forward || input.strafe ? Math.atan2(input.strafe, input.forward) : 0);
      const speed = leap ? 4 : 13;
      this.burstX = Math.cos(direction) * speed * MOVEMENT_STEP;
      this.burstY = Math.sin(direction) * speed * MOVEMENT_STEP;
      this.burstTicks = leap ? 18 : 10;
      this.kit.stamina -= leap ? 0.5 : 1;
      if (!leap) this.dashAt = this.elapsed + 1.6;
      this.feedback(leap ? "SPRINT LEAP" : "AIR DASH");
      this.events.push("miss");
    }
    if (this.burstTicks > 0) {
      this.burstTicks--;
      moveInCity(p, this.burstX, this.burstY, this.world.grid);
    }
  }

  advance(input: PlayerInput, autoReload = true, autoAmmo = false) {
    if (this.frozen) return;
    this.elapsed += MOVEMENT_STEP;
    if (this.stage === "extract" && this.escapeAt > 0 && this.elapsed >= this.escapeAt) {
      this.stage = "overrun";
      this.graham.health = 0;
      this.dispatch = "Runway collapsed";
      return;
    }
    this.collectBlood();
    if (autoAmmo && this.graham.weapons.some((w) => Number.isFinite(ammo[w][1]))) {
      const box = this.room?.boxes.find(
        (b) => b.item === "ammo" && !this.searched.has(b.id) && this.canReach(b, 1.32),
      );
      if (box) this.collect(box, rewards.ammo);
    }
    if (this.elapsed >= this.feedbackUntil) this.feedbackText = "";
    if (this.venting)
      this.laserHeat = Math.min(
        this.laserHeat,
        (this.coolAt - this.elapsed) / (this.mods.has("laser") ? 1.5 : 2),
      );
    else if (this.coolAt) {
      this.coolAt = this.laserHeat = 0;
    } else if (this.elapsed >= this.nextShotAt + 0.15)
      this.laserHeat = Math.max(0, this.laserHeat - MOVEMENT_STEP * (this.mods.has("laser") ? 0.72 : 0.48));
    if (this.boost) this.kit.stamina = 4;
    if (this.elapsed > this.warningUntil) this.warning = "";
    const player = this.graham;
    const { x, y, airTime } = player;
    if (
      this.kit.tick(
        MOVEMENT_STEP,
        !!input.sprint && !!(input.forward || input.strafe),
        !!input.aim,
        autoReload,
      )
    )
      this.events.push("reload");
    this.mobility(input);
    applyFlight(player, input, MOVEMENT_STEP);
    applyMovement(
      player,
      {
        ...input,
        jump: player.suited ? false : input.jump,
        speed: this.kit.aim
          ? this.kit.perks.has("steady")
            ? 0.95
            : 0.72
          : this.kit.sprint
            ? this.kit.perks.has("stride")
              ? 1.55
              : 1.35
            : 1,
      },
      MOVEMENT_STEP,
      this.world.grid,
    );
    if (this.room) player.altitude = Math.min(player.altitude, 1);
    if (airTime && !player.airTime) this.events.push("land");
    if (!player.airTime) this.steps += Math.hypot(player.x - x, player.y - y);
    if (this.steps > (this.kit.sprint ? 1.9 : 2.3)) {
      this.steps = 0;
      this.events.push("step");
    }
    const job = this.job;
    if (job && this.onJob && this.canReach(job, 1.8)) {
      this.jobTime += MOVEMENT_STEP;
      if (this.jobTime >= job.seconds) {
        this.jobsDone.add(this.wave);
        this.onJob = false;
        if (this.wave === 1) this.kit.armor = Math.min(75, this.kit.armor + 25);
        if (this.wave === 2) player.health = Math.min(MAX_HEALTH, player.health + 40);
        if (this.wave === 3) this.shock += 18;
        if (this.wave === 4) this.bloodPoints += 100;
        this.award("side", 60);
        this.events.push("reward");
        this.feedback(job.reward + " · +60 pts");
        this.dispatch = "Sam: " + job.room + " secure. " + job.reward + ".";
      }
    }
    if (this.mission === missions[1] && this.canReach(missions[1], 2.5)) {
      if (!this.spawned) this.nextSpawnAt = this.elapsed;
      this.hold = Math.min(6, this.hold + MOVEMENT_STEP);
      if (this.hold >= 6) {
        this.events.push("reward");
        this.dispatch = reports[1][0];
        this.checkGuardian();
      }
    }
    if (this.defending && this.canReach(sites.relay, 3)) {
      this.relay += MOVEMENT_STEP;
      if (this.relay >= 6) {
        this.kit.armor = Math.max(this.kit.armor, 25);
        this.defending = false;
        this.award("side", 50);
        this.dispatch = "Relay online · armor restored · +50 pts";
        this.events.push("reward");
      }
    }
    const cell = cityCell(player);
    const travel = Math.atan2(player.y - y, player.x - x);
    const moving = Math.hypot(player.x - x, player.y - y) > 0.01;
    this.director(moving ? travel : undefined);
    let pursuers = 0;
    for (const [id, zombie] of this.zombies) {
      const boss = id === EPSTEIN.id;
      const visible = !this.sheltered && hasLineOfSight(zombie, player, this.world.enemies);
      const kind = zombie.kind ?? (boss ? "boss" : "walker");
      if (this.special(zombie, kind, visible)) continue;
      const d = this.distanceTo(zombie);
      if (visible && d <= 1.05 && !this.airborne()) {
        if (this.elapsed >= zombie.nextAttackAt && this.elapsed >= this.swipeAt) {
          const duration = this.difficulty === "Story" ? 0.72 : this.difficulty === "Nightmare" ? 0.45 : 0.56;
          zombie.action = {
            swipe: true,
            duration,
            at: this.elapsed + duration,
            dx: d ? (player.x - zombie.x) / d : Math.cos(player.angle),
            dy: d ? (player.y - zombie.y) / d : Math.sin(player.angle),
            distance: d,
          };
          this.swipeAt = this.elapsed + 0.34;
          this.events.push(
            zombie.elite && !boss
              ? kind === "brute"
                ? "warden-wind"
                : "bloom-wind"
              : kind === "crawler" || kind === "leech" || kind === "stalker"
                ? kind
                : "swipe",
          );
        }
        continue;
      }
      // A clear ray can still skim a corner too tightly for a full-sized body.
      const direct = visible && canPursue(zombie, player, this.world.enemies);
      if (!direct && this.route?.cell !== cell) {
        this.route = { cell, distances: distancesFrom(player, this.world.enemies) };
      }
      const waypoint = direct ? player : chaseWaypoint(zombie, player, this.route!.distances);
      let dx = waypoint.x - zombie.x;
      let dy = waypoint.y - zombie.y;
      // Keep one chaser on target. Others lead the escape line or close from opposite sides.
      const role = direct && !zombie.elite ? pursuers++ % 4 : 0;
      if (role && d > 2 && d < 10) {
        const lead = role === 1 && moving;
        const offset = lead ? travel : Math.atan2(dy, dx) + (role === 2 ? 1 : -1) * Math.PI / 2;
        const reach = Math.min(lead ? 3.4 : 1.8, (d - 2) * 0.7);
        const target = { x: player.x + reach * Math.cos(offset), y: player.y + reach * Math.sin(offset) };
        if (canPursue(player, target, this.world.enemies) && canPursue(zombie, target, this.world.enemies)) {
          dx = target.x - zombie.x;
          dy = target.y - zombie.y;
        }
      } else if (direct && kind === "stalker" && d > 2.2 && d < 8) {
        const side = Math.sin(player.angle) * dx > Math.cos(player.angle) * dy ? 1 : -1;
        const fx = dx - side * dy * 1.35,
          fy = dy + side * dx * 1.35;
        const flank = { x: zombie.x + (fx / d) * 0.6, y: zombie.y + (fy / d) * 0.6 };
        if (canPursue(zombie, flank, this.world.enemies) && canPursue(flank, player, this.world.enemies)) {
          dx = fx;
          dy = fy;
        }
      }
      const step = Math.min(
        1,
        (monsters[kind].speed * (role ? 1.25 : 1.08) *
          this.pursuitSpeed *
          (!visible && !this.sheltered && this.elapsed < this.noiseUntil && d < this.noiseRadius ? 1.18 : 1) *
          (d > 7 || (!visible && !this.sheltered) ? 1.55 : 1) *
          MOVEMENT_STEP) /
          (Math.hypot(dx, dy) || 1),
      );
      moveInCity(zombie, dx * step, dy * step, this.world.enemies);
      if (visible)
        for (const other of this.zombies.values()) {
          const dist = Math.hypot(zombie.x - other.x, zombie.y - other.y);
          if (other !== zombie && dist < 0.62)
            moveInCity(
              zombie,
              dist ? ((zombie.x - other.x) * 0.013) / dist : 0.013,
              dist ? ((zombie.y - other.y) * 0.013) / dist : 0,
              this.world.enemies,
            );
        }
    }

    this.advanceProjectiles();
  }

  private advanceProjectiles() {
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const pool = this.pools[i];
      if (pool.until < this.elapsed) this.pools.splice(i, 1);
      else if (this.graham.altitude < 0.5 && this.canReach(pool, 1.15)) this.hurt(4, pool);
    }
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const shot = this.projectiles[i];
      if (shot.height !== undefined) {
        const step = 10 * MOVEMENT_STEP;
        shot.height += shot.rise! * step;
        shot.x += shot.dx * step;
        shot.y += shot.dy * step;
        if (shot.height > 9 || tileAt(shot.x, shot.y, this.world.enemies) !== "0")
          this.projectiles.splice(i, 1);
        else if (Math.abs(shot.height - this.graham.altitude - 1.15) < 0.85 && this.canReach(shot, 0.55)) {
          this.projectiles.splice(i, 1);
          this.hurt(13, shot);
        }
        continue;
      }
      const travel = (shot.stinger ? 7 : EPSTEIN.shotSpeed) * MOVEMENT_STEP;
      shot.x += shot.dx * travel;
      shot.y += shot.dy * travel;
      if (tileAt(shot.x, shot.y, this.world.enemies) !== "0") {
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
      if ((shot.stinger ? !this.airborne() : this.graham.altitude <= 1.05) && this.canReach(shot, shot.stinger ? 0.32 : EPSTEIN.shotRadius + 0.18)) {
        this.projectiles.splice(i, 1);
        this.hurt(EPSTEIN.shotDamage, shot);
      }
    }
  }

  // Horizontal guidance only. The player still controls elevation.
  aimTarget() {
    if (this.sheltered || this.frozen) return;
    const p = this.graham;
    const range = weaponStats(p.weaponType).range;
    let best: number | undefined;
    for (const z of this.zombies.values()) {
      const dist = this.distanceTo(z);
      const delta = shortestAngle(Math.atan2(z.y - p.y, z.x - p.x) - p.angle);
      const height = eyeHeight(p) + Math.tan(p.pitch) * dist;
      if (
        dist >= range ||
        Math.abs(delta) >= Math.abs(best ?? 0.15) ||
        height < 0 ||
        height > 2.05 * monsterSize(z.kind ?? "walker", z.elite).height ||
        !hasLineOfSight(p, z, this.world.enemies)
      )
        continue;
      best = delta;
    }
    return best;
  }
  fire() {
    if (this.sheltered || (this.graham.weaponType === "laser" && this.venting)) return;
    if (!this.frozen && !this.kit.current.mag && !this.kit.current.reserve) {
      if (this.kit.weapons.has("pistol")) this.kit.select("pistol");
      else if ([...this.kit.weapons.values()].some((g) => g.mag || g.reserve)) this.switchWeapon();
      else {
        this.takeWeapon("pistol");
        this.dispatch = "Both weapons empty. Emergency pistol recovered.";
      }
    }
    if (this.frozen || this.elapsed + 1e-6 < this.nextShotAt || !this.kit.consume()) return;
    const p = this.graham,
      name = p.weaponType,
      w = weaponStats(name),
      blade = name === "lightsaber",
      buck = w.pellets > 1,
      laser = name === "laser";
    const charged = !blade && !laser && this.shock > 0;
    if (charged) this.shock--;
    if (laser) {
      this.laserHeat = Math.min(1, this.laserHeat + w.cooldown / 2);
      if (this.laserHeat >= 1) {
        this.coolAt = this.elapsed + (this.mods.has("laser") ? 1.5 : 2);
        this.feedback("OVERHEATED · COOLING");
      }
    }
    this.combo = blade ? (this.elapsed <= this.bladeUntil ? (this.combo % 3) + 1 : 1) : 0;
    const finisher = this.combo === 3 && this.kit.stamina >= 0.6;
    if (blade) this.bladeUntil = this.elapsed + 0.8;
    if (finisher) {
      this.kit.stamina -= 0.6;
      this.feedback("BLADE COMBO · +2");
    }
    this.noiseRadius =
      this.mods.get(name) === "suppressor"
        ? 2
        : blade
          ? 0
          : laser
            ? 4
            : buck || name === "lmg" || name === "railgun"
              ? 14
              : name === "pistol"
                ? 6
                : 9;
    this.noiseUntil = this.elapsed + 1.4;
    this.stats.shots++;
    this.nextShotAt = this.elapsed + w.cooldown * (this.kit.perks.has("burst") ? 0.9 : 1);
    const targets = new Map<string, { z: Zombie; damage: number; head: boolean }>();
    const eye = eyeHeight(p);
    const rays: { x: number; y: number; z: number; surface: boolean }[] = [];
    const impacts: {
      x: number;
      y: number;
      z: number;
      metal: boolean;
      head: boolean;
      lethal: boolean;
      boss: boolean;
      damage: number;
    }[] = [];
    const slope = Math.tan(p.pitch);
    for (const offset of buck
      ? Array.from({ length: w.pellets }, (_, i) => ((2 * i) / (w.pellets - 1) - 1) * w.spread)
      : [0]) {
      let nearest =
        w.range * (this.kit.barrels.has(name) ? 1.25 : 1) * (!blade && this.kit.perks.has("reach") ? 1.2 : 1);
      let selected = "";
      const hits = [];
      for (const [id, z] of this.zombies) {
        const d = this.distanceTo(z),
          boss = id === EPSTEIN.id;
        const shape = monsterSize(z.kind ?? (boss ? "boss" : "walker"), z.elite);
        const h = eye + Math.tan(p.pitch) * d;
        const angle = Math.abs(
          shortestAngle(Math.atan2(z.y - p.y, z.x - p.x) - p.angle - offset * (this.kit.aim ? 0.65 : 1)),
        );
        if (
          d >= nearest ||
          angle > (buck ? 0.01 : w.spread) + Math.atan((0.42 * shape.width) / Math.max(d, 0.2)) ||
          h < 0 ||
          h > 2.05 * shape.height ||
          !hasLineOfSight(p, z, this.world.grid)
        )
          continue;
        if (!w.pierce) {
          nearest = d;
          selected = id;
        }
        hits.push({ id, z, boss, head: !blade && h >= 1.72 * shape.height });
      }
      // Report the resolved pellet endpoint, including aim tolerance, without simulating damage twice.
      if (!blade && !laser) {
        const target = this.zombies.get(selected);
        const angle = p.angle + offset * (this.kit.aim ? 0.65 : 1);
        const wall = raycast(p.x, p.y, angle, nearest, this.world.grid);
        const floor = slope < 0 ? -eye / slope : Infinity;
        const d = Math.max(0, Math.min(wall.distance, floor) - 0.035);
        rays.push(
          target
            ? { x: target.x, y: eye + slope * nearest, z: target.y, surface: false }
            : {
                x: p.x + Math.cos(angle) * d,
                y: eye + slope * d,
                z: p.y + Math.sin(angle) * d,
                surface: wall.tile !== "0" || floor <= nearest,
              },
        );
      }
      for (const { id, z, boss, head } of hits) {
        if (!w.pierce && id !== selected) continue;
        const base =
          w.damage * (1 + upgradeRate(name) * (this.ranks.get(name) ?? 0)) +
          (charged ? (buck ? 0.25 : 1) : 0) +
          (blade && this.kit.perks.has("blade") ? 3 : 0) +
          (finisher ? 2 : 0);
        const damage =
          base * (head ? (boss ? 1.3 : 2) : 1) * (boss && (z.rest ?? 0) > this.elapsed ? 1.5 : 1);
        targets.set(id, { z, damage: (targets.get(id)?.damage ?? 0) + damage, head });
      }
    }
    if (targets.size) this.stats.hits++;
    let kill = false,
      critical = false;
    for (const [id, { z, damage, head }] of targets) {
      const armored = z.kind === "plated" && !z.broken;
      const hp = z.health;
      const before = sirenPhase(z.health);
      const perks = this.kit.perks;
      z.health -=
        damage *
        (armored && !head && !blade && this.mods.get(name) !== "piercer" ? 0.5 : 1) *
        (perks.has("marksman") && head ? 1.25 : 1) *
        (perks.has("hunter") && (z.elite || id === EPSTEIN.id) ? 1.2 : 1) *
        (perks.has("fury") && p.health < 35 ? 1.4 : 1);
      if (id === EPSTEIN.id && sirenPhase(z.health) !== before) {
        z.health = before === 1 ? 32 : before === 2 ? 16 : 8;
        this.strike = 0;
        z.action = undefined;
        z.nextAttackAt = this.elapsed + 0.35;
        z.rest = this.elapsed + 0.35;
        this.warning = "";
        this.events.push("siren-shift");
        this.feedback(
          before === 1
            ? "PHASE 2 · BLOOM STINGERS"
            : before === 2
              ? "PHASE 3 · DREDGER HOOK"
              : "PHASE 4 · MIMIC OVERDRIVE",
        );
      }
      impacts.push({
        x: z.x,
        y: eye + slope * this.distanceTo(z),
        z: z.y,
        head,
        metal: id === EPSTEIN.id || (armored && !head),
        lethal: z.health <= 0,
        boss: !!z.elite || id === EPSTEIN.id,
        damage: hp - Math.max(0, z.health),
      });
      if (z.elite && z.kind === "brute" && hp > this.guardian.health / 2 && z.health <= this.guardian.health / 2 && z.health > 0)
        this.feedback("WARDEN ENRAGED · DOUBLE SLAMS");
      if (armored && !head && z.health > 0 && z.health <= 2) {
        z.broken = true;
        this.feedback("ARMOR BROKEN");
        this.events.push("counter");
      }
      if (head) {
        critical = true;
        this.stats.heads++;
        if (this.kit.perks.has("focus") && this.elapsed >= this.healAt) {
          p.health = Math.min(MAX_HEALTH, p.health + 4);
          this.healAt = this.elapsed + 3;
        }
      }
      if (z.health > 0) {
        if (!z.elite && id !== EPSTEIN.id) {
          if (z.action && (z.kind === "howler" || head || charged || blade || damage >= 3)) {
            this.interrupt(z, 0.85);
            this.warning = "";
            this.feedback("INTERRUPTED");
          } else if (!z.action) z.flinch = this.elapsed + 0.17;
        }
        continue;
      }
      if (z.action) this.warning = "";
      kill = true;
      this.zombies.delete(id);
      if (z.kind === "volatile") {
        this.pools.push({ x: z.x, y: z.y, until: this.elapsed + 4 });
        this.feedback("ACID · Keep clear");
      }
      const bounty =
        z.elite || id === EPSTEIN.id ? 50 : z.kind === "brute" ? 25 : z.kind && z.kind !== "walker" ? 15 : 10;
      this.bloodDrops.push({
        x: z.x,
        y: z.y,
        born: this.elapsed,
        value: bounty * (this.ruleIndex === 0 ? 2 : 1),
      });
      p.kills++;
      if (z.elite || id === EPSTEIN.id) this.guardiansDown++;
      this.mastery[name] = (this.mastery[name] ?? 0) + 1;
      if (perks.has("bounty")) this.bloodPoints += 3;
      if (perks.has("siphon")) p.health = Math.min(MAX_HEALTH, p.health + 2);
      if (perks.has("plating") && this.kit.armor < 35) this.kit.armor = Math.min(35, this.kit.armor + 2);
      this.streak = this.elapsed - this.lastKill < 5 ? Math.min(5, this.streak + 1) : 1;
      this.stats.best = Math.max(this.stats.best, this.streak);
      this.award("base", id === EPSTEIN.id ? EPSTEIN.points : z.elite ? 50 : ZOMBIE_POINTS);
      this.award(
        "skill",
        (head ? 5 : 0) + (this.streak - 1) * 2 + (this.previous && this.previous !== name ? 3 : 0),
      );
      this.previous = name;
      this.lastKill = this.elapsed;
      if (this.streak >= 3 && !z.elite && z.kind !== "volatile") this.feedback("STREAK ×" + this.streak);
      if (z.elite && id !== EPSTEIN.id) {
        this.events.push(
          z.kind === "mimic"
            ? "mimic-fall"
            : z.kind === "dredger"
              ? "dredger-fall"
              : z.kind === "brute"
                ? "warden-fall"
                : "bloom-fall",
        );
        this.projectiles.length = this.pools.length = 0;
        this.nextWave();
        break;
      }
      if (z.extra) continue;
      if (id === EPSTEIN.id) {
        this.events.push("siren-fall");
        this.projectiles.length = this.pools.length = this.patrol = 0;
        this.zombies.clear();
        if (this.endless) this.nextWave();
        else {
          this.warning = "";
          this.stage = "rescue";
          this.onJob = false;
          this.meghanLocated = true;
          this.dispatch = "Meghan: Graham, I’m here. Follow the green marker.";
        }
      } else {
        this.undeadRemaining--;
        this.inWave++;
        if (this.inWave === this.quota) {
          if (!this.endless) this.checkGuardian();
          else if (this.wave % 5 === 0) this.startBossFight();
          else this.nextWave();
        }
      }
    }
    return { hit: !!targets.size, kill, critical, weaponType: name, rays, impacts, charged };
  }
  private lockerAmmo = new Map<string, { mag: number; reserve: number }>();
  switchWeapon(direction = 1) {
    if (this.frozen) return;
    const { weapons, equippedSlot } = this.graham;
    this.kit.select(weapons[(equippedSlot + direction + weapons.length) % weapons.length]);
  }
  private takeWeapon(name: string) {
    const p = this.graham;
    if (this.twoSlots && !this.kit.weapons.has(name) && p.weapons.length === 2) {
      const old = p.weaponType;
      this.lockerAmmo.set(old, this.kit.current);
      this.kit.weapons.delete(old);

      p.weapons[p.equippedSlot] = name;
    }

    this.kit.give(name, this.lockerAmmo.get(name));
    this.lockerAmmo.delete(name);
  }
  readonly searched = new Set<string>();
  shock = 0;
  private sprintUntil = 0;
  private transitUntil = 0;
  get boost() {
    return Math.max(0, Math.ceil(this.sprintUntil - this.elapsed));
  }
  get room() {
    const room = roomAt(this.graham.x, this.graham.y);
    return room && this.world.rooms.includes(room) ? room : undefined;
  }

  plus = false;
  mastery: Record<string, number> = {};
  bloodPoints = 0;
  readonly bloodDrops: (Point & { value: number; born: number })[] = [];
  readonly ranks = new Map<string, number>();
  shopping = false;
  get sheltered() {
    return this.room?.name === "SAFEHOUSE";
  }
  get atShop() {
    return (
      this.room?.name === "SAFEHOUSE" &&
      this.room.boxes.every((b) => this.searched.has(b.id) || this.distanceTo(b) > 0.85)
    );
  }
  get stock() {
    const name = this.graham.weaponType,
      level = this.ranks.get(name) ?? 0;
    const items = [
      {
        id: "upgrade",
        title: name.toUpperCase() + " · " + (level === 3 ? "MAX" : "Tier " + (level + 1)),
        detail: "+" + upgradeRate(name) * 100 + "% base damage per tier",
        cost: 30 + level * 25,
        locked: level === 3 ? "Maxed" : "",
      },
    ];
    for (const [id, w] of Object.entries(WEAPONS).sort(([, a], [, b]) => a.cost - b.cost)) {
      const stored = this.lockerAmmo.has(id);
      if (id === "pistol" && !stored) continue;
      items.push({
        id,
        title: id === "machinepistol" ? "MACHINE PISTOL" : id === "sawedoff" ? "SAWED-OFF" : id.toUpperCase(),
        detail: stored ? "Stored · retrieve free" : w.detail,
        cost: stored ? 0 : w.cost,
        locked: this.kit.weapons.has(id)
          ? "Owned"
          : (unlockTier[id] ?? 1) > this.tier
            ? (this.endless ? "Wave " : "Level ") + unlockTier[id]
            : "",
      });
    }
    return items;
  }
  gunCard(name: string) {
    const w = weaponStats(name);
    const rank = this.ranks.get(name) ?? 0;
    const damage = w.damage * (1 + rank * upgradeRate(name));
    const range =
      w.range *
      (this.kit.barrels.has(name) ? 1.25 : 1) *
      (name !== "lightsaber" && this.kit.perks.has("reach") ? 1.2 : 1);
    const reload =
      w.reload * (this.kit.loaders.has(name) ? 0.8 : 1) * (this.kit.perks.has("loader") ? 0.7 : 1);
    return (
      +damage.toFixed(2) +
      (w.pellets > 1 ? "×" + w.pellets : "") +
      " dmg · " +
      +(1 / (w.cooldown * (this.kit.perks.has("burst") ? 0.9 : 1))).toFixed(1) +
      "/s · " +
      +range.toFixed(1) +
      " m" +
      (Number.isFinite(w.mag)
        ? " · " + w.mag + " mag · " + +reload.toFixed(2) + "s" + (name === "shotgun" ? "/shell" : "")
        : "") +
      (this.mods.has(name) ? " · " + this.mods.get(name) : "")
    );
  }
  get equipment() {
    const name = this.graham.weaponType;
    const w = weaponStats(name);
    const slot = (id: string) =>
      this.mods.get(name) === id ? "Installed" : this.mods.has(name) ? "Slot full" : "";
    return [
      {
        id: "plates",
        title: "Armor plates",
        detail: "Repair 25 armor up to 50",
        cost: 45,
        locked: this.kit.armor >= 50 ? "Full" : "",
      },
      {
        id: "trauma",
        title: "Trauma kit",
        detail: "Recover 30 HP",
        cost: 35,
        locked: this.graham.health >= MAX_HEALTH ? "Full" : "",
      },
      {
        id: "charge",
        title: "Shock pack",
        detail: "6 enhanced shots for any firearm",
        cost: 30,
        locked: this.shock >= 24 ? "Full" : "",
      },
      ...(name === "laser"
        ? [
            {
              id: "coolant",
              title: "Laser · Heat sink",
              detail: "50% faster passive cooling · 1.5s lockout",
              cost: 65,
              locked: slot("coolant"),
            },
          ]
        : []),
      ...(Number.isFinite(w.reserve)
        ? [
            {
              id: "refill",
              title: name.toUpperCase() + " · Reserve",
              detail: "+" + w.mag + " rounds · " + this.kit.current.reserve + " stored",
              cost: 15,
              locked: this.kit.current.reserve >= w.reserve * 2 ? "Full" : "",
            },
          ]
        : []),
      ...(!Number.isFinite(this.kit.current.mag)
        ? []
        : [
            {
              id: "piercer",
              title: "Piercing rounds",
              detail: "Ignore Plated body armor · uses mod slot",
              cost: 45,
              locked: slot("piercer"),
            },
            ...(w.pellets === 1 && !w.pierce
              ? [
                  {
                    id: "suppressor",
                    title: "Suppressor",
                    detail: "Reduce noise radius to 2 m · uses mod slot",
                    cost: 35,
                    locked: slot("suppressor"),
                  },
                ]
              : []),
            {
              id: "magwell",
              title: name.toUpperCase() + " · Speed loader",
              detail: "20% faster reloads on this weapon",
              cost: 65,
              locked: this.kit.loaders.has(name) ? "Installed" : "",
            },
            {
              id: "barrel",
              title: name.toUpperCase() + " · Extended barrel",
              detail: "25% longer effective range",
              cost: 55,
              locked: this.kit.barrels.has(name) ? "Installed" : "",
            },
          ]),
    ];
  }
  buy(id: string) {
    if (!this.shopping || !this.atShop || this.finished) return false;
    const item = [...this.stock, ...this.equipment].find((i) => i.id === id);
    if (!item || item.locked || item.cost > this.bloodPoints) return false;
    const name = this.graham.weaponType;
    if (id === "coolant" || id === "suppressor" || id === "piercer") this.mods.set(name, id);
    else if (id === "refill") this.kit.current.reserve += weaponStats(name).mag;
    else if (id === "charge") this.shock += 6;
    else if (id === "plates") this.kit.armor = Math.min(50, this.kit.armor + 25);
    else if (id === "trauma") this.graham.health = Math.min(MAX_HEALTH, this.graham.health + 30);
    else if (id === "magwell") this.kit.loaders.add(name);
    else if (id === "barrel") this.kit.barrels.add(name);
    else if (id === "upgrade") this.ranks.set(name, (this.ranks.get(name) ?? 0) + 1);
    else this.takeWeapon(id);
    this.bloodPoints -= item.cost;
    return true;
  }
  private collectBlood() {
    let total = 0;
    for (let i = this.bloodDrops.length - 1; i >= 0; i--) {
      const drop = this.bloodDrops[i],
        age = this.elapsed - drop.born;
      if (age >= 5 || (age >= 0.35 && this.canReach(drop, 2.5))) {
        total += drop.value;
        this.bloodDrops.splice(i, 1);
      }
    }
    if (total) {
      this.bloodPoints += total;
      this.feedback("+" + total + " Blood Points");
      this.events.push("reward");
    }
  }
  private supplies() {
    const room = this.room;
    if (!room) return;
    const box = room.boxes
      .filter(
        (b) =>
          !this.searched.has(b.id) &&
          this.canReach(b, 1.32) &&
          (b.item !== "pass" || this.elapsed >= this.transitUntil),
      )
      .sort((a, b) => this.distanceTo(a) - this.distanceTo(b))[0];
    if (!box) return;
    const { item } = box;
    const label =
      item === "pass"
        ? "Ride to " + (room.name === "METRO N" ? "South" : "North") + " station"
        : rewards[item];
    return { label, perform: () => this.collect(box, label) };
  }
  private collect(box: Supply, label: string) {
    if (this.frozen || this.searched.has(box.id) || !this.canReach(box, 1.32)) return;
    const p = this.graham,
      k = this.kit;
    if (box.item === "pass") {
      if (this.elapsed < this.transitUntil) return;
      const destination = boxes.find((b) => b.item === "pass" && b !== box)!;
      p.x = destination.x - 1.16;
      p.y = destination.y;
      p.angle = -Math.PI / 2;
      p.pitch = 0;
      this.transitUntil = this.elapsed + 2;
      this.dispatch = "Metro · " + this.room?.name;
      return;
    }
    if ((box.item === "med" && p.health >= MAX_HEALTH) || (box.item === "armor" && k.armor >= 75)) {
      this.dispatch = "Already full · supplies left here";
      this.feedback("FULL · Saved for later");
      return;
    }
    switch (box.item) {
      case "med":
        p.health = Math.min(MAX_HEALTH, p.health + 50);
        break;
      case "armor":
        k.armor = Math.min(75, k.armor + 30);
        break;
      case "stim":
        this.sprintUntil = Math.max(this.elapsed, this.sprintUntil) + 25;
        break;
      case "shock":
        this.shock += 12;
        break;
      case "cache":
        k.armor = Math.min(75, k.armor + 40);
        this.patrol += 2;
        this.resupply();
        break;
      case "ammo": {
        let loaded = false;
        for (const [name, gun] of k.weapons)
          if (Number.isFinite(gun.reserve)) {
            gun.reserve += 2 * ammo[name][0] * (k.perks.has("stock") ? 2 : 1);
            loaded = true;
          }
        if (!loaded) {
          this.feedback("Bring a gun with limited ammo");
          return;
        }
        break;
      }
    }
    this.searched.add(box.id);
    this.award("side", 10);
    this.dispatch = "Recovered · " + label;
    if (!this.endless && !this.intel.has(this.level)) {
      const note = [
        "Gate log — The Warden ordered the gates welded shut from outside.",
        "Triage — Doug counted six seconds between pulses. The beacon can jam them.",
        "Manifest — The cultures left Helix under a vaccine label. The crew never knew.",
        "Server copy — Meghan saved the evidence on the emergency network.",
        "Tower log — Aiden kept the escape route quiet by cutting the van radio.",
      ][this.level - 1];
      this.intel.set(this.level, note);
      this.dispatch = note;
      this.feedback("Intel recovered · Read in pause menu");
    } else this.feedback("+10 · " + label);
  }
  feedbackText = "";
  private feedbackUntil = 0;
  private feedback(text: string) {
    this.feedbackText = text;
    this.feedbackUntil = this.elapsed + 1.5;
  }
  get interaction() {
    if (this.frozen) return;
    const job = this.job;
    if (job && !this.onJob && this.canReach(job, 0.85))
      return {
        label: job.label + " · Hold " + job.seconds + "s / alerts 2",
        perform: () => {
          if (this.frozen || this.onJob || this.job !== job || !this.canReach(job, 0.85)) return;
          this.onJob = true;
          this.tracking = "job";
          this.patrol += 2;
          this.events.push("danger");
        },
      };
    const stash = this.deadDrop;
    if (stash && this.canReach(stash, 1.55))
      return {
        label: "Recover hidden case",
        perform: () => {
          if (this.frozen || this.deadDrop !== stash || !this.canReach(stash, 1.55)) return;
          this.secrets.add(this.wave);
          this.dispatch = [
            "Ben: My spare transmitter! Sam owes me lunch.",
            "Doug: Antitoxin. Tell me you kept that cold, bro.",
            "Crew: Found our emergency ration? Yes, it’s mostly batteries.",
            "Louis: Prototype ammo. The warranty expired yesterday.",
            "Meghan: I hid that before they caught me. Make it count.",
          ][this.level - 1];
          this.bloodPoints += 40;
          this.shock += 6;
          this.award("side", 40);
          this.events.push("reward");
          this.feedback("CASE · +40 BP · 6 shock shots");
        },
      };
    const goal = this.mission;
    if (goal && this.level >= 3 && this.canReach(goal, 1.6))
      return {
        label: "Activate " + goal.label,
        perform: () => {
          if (this.frozen || this.mission !== goal || !this.canReach(goal, 1.6)) return;
          this.dispatch = reports[this.level - 1][this.task++];
          this.feedback(goal.label + " · complete");
          this.events.push("reward");
          if (this.mission) this.patrol += 2;
          this.checkGuardian();
        },
      };
    if (this.mission === missions[0] && this.canReach(missions[0], 1.6))
      return {
        label: "Restart breaker",
        perform: () => {
          if (this.frozen || this.mission !== missions[0] || !this.canReach(missions[0], 1.6)) return;
          this.powered = true;
          this.events.push("reward");
          this.dispatch = reports[0][0];
          this.checkGuardian();
        },
      };
    if (this.stage === "rescue" && this.canReach(MEGHAN, MEGHAN.rescueRadius)) {
      return {
        label: "Rescue Meghan",
        perform: () => {
          if (this.stage !== "rescue" || this.frozen || !this.canReach(MEGHAN, MEGHAN.rescueRadius)) return;
          this.stage = "extract";
          this.escapeAt = this.elapsed + (this.difficulty === "Nightmare" ? 75 : 120);
          this.patrol = this.jobsDone.has(5) ? 0 : 2;
          this.resupply();
          this.dispatch = "Meghan: I cut the alarm. South, then east to Aiden!";
        },
      };
    }
    if (this.stage === "extract" && this.canReach(ALLIES.aiden, NPC_RADIUS)) {
      return {
        label: "Leave with Aiden",
        perform: () => {
          if (this.stage !== "extract" || this.frozen || !this.canReach(ALLIES.aiden, NPC_RADIUS)) return;
          this.award("finish", 100 + this.graham.health + Math.max(0, 30 - Math.floor(this.time / 10)));
          this.stage = "cleared";
        },
      };
    }

    if (this.atShop)
      return {
        label: "Open Blood Shop",
        perform: () => {
          if (!this.frozen && this.atShop) this.shopping = true;
        },
      };
    const supply = this.supplies();
    if (supply) return supply;
    if (this.activeSite("relay") && !this.defending && this.canReach(sites.relay, 1.6))
      return {
        label: "Armor + 50 pts / defend 6s vs 2 enemies",
        perform: () => {
          if (this.defending || this.relay >= 6) return;
          this.defending = true;
          this.patrol += 2;
        },
      };
    for (const [id, ally] of Object.entries(this.allies) as [Ally, (typeof ALLIES)[Ally]][]) {
      if (!this.activeAlly(id)) continue;
      if (this.receivedAid.has(id) || !this.canReach(ally, NPC_RADIUS)) continue;
      return { label: `Talk to ${ally.name}`, perform: () => this.talkTo(id) };
    }

    if (this.wave > 1 && !this.spawned && this.stage === "horde")
      return {
        label: this.endless ? "Start wave" : "Call horde early",
        perform: () => {
          this.nextSpawnAt = this.elapsed;
        },
      };
  }

  private talkTo(id: Ally) {
    if (id === "doug" && this.graham.health === MAX_HEALTH) {
      this.dispatch = "Doug: You straight for now. Come back if you get banged up.";
      return;
    }
    this.receivedAid.add(id);
    switch (id) {
      case "ben":
        this.kit.armor = Math.min(75, this.kit.armor + 15);
        this.dispatch = "Ben: I stayed to guard the evac gate. Take my armor. Green $ sells guns.";
        break;
      case "doug":
        this.graham.health = Math.min(MAX_HEALTH, this.graham.health + 50);
        this.dispatch = "Doug: Clinic still open. You my first patient with a pulse, for real.";
        break;
      case "louis":
        this.meghanLocated = !this.endless;
        this.graham.suited = true;
        this.dispatch =
          "Louis: Helix test suit. Hold jump to fly. The Blood Shop sells the palm beam." +
          (this.endless ? "" : " Meghan is marked.");
        break;
      case "aiden":
        this.dispatch = "Aiden: I’ve got the van running. Bring Meghan here when she’s free.";
        break;
    }
  }

  private distanceTo(point: Point) {
    return Math.hypot(this.graham.x - point.x, this.graham.y - point.y);
  }

  private airborne() {
    return (this.graham.altitude ?? 0) > 1.05 || jumpHeight(this.graham.airTime) > 0.12;
  }
  private canReach(point: Point, radius: number) {
    return this.distanceTo(point) <= radius && hasLineOfSight(this.graham, point, this.world.grid);
  }

  private startBossFight() {
    this.stage = "boss";
    this.strike = 0;
    this.dispatch = "Sam Elstad: The streets are clear. Epstein activated the Siren. Watch its core.";
    this.resupply();
    this.kit.armor = Math.max(this.kit.armor, this.difficulty === "Nightmare" ? 10 : 25);
    const guardian = this.guardian;
    this.spawn(guardian.kind, false, true);
    if (guardian.kind === "boss") this.events.push("siren-start");
    else
      this.events.push(
        guardian.kind === "mimic"
          ? "mimic-wind"
          : guardian.kind === "dredger"
            ? "dredger-wind"
            : guardian.kind === "brute"
              ? "warden-entry"
              : "bloom-entry",
      );
    if (guardian.id !== EPSTEIN.id) this.dispatch = guardian.name + " · " + guardian.hint;

    if (this.endless) this.dispatch = "Elite wave · dodge the shots, punish the charge.";
  }
}
