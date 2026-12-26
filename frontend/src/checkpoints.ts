import { Campaign } from "./Campaign";
import { perks } from "./kit";
import { MAX_HEALTH, districts, presets, monsters } from "./rules";
import { WEAPONS } from "../../shared/weapons";
import { tileAt } from "../../shared/cityMap";

const prefix = "sirens.campaign.1.";
type Slot = "continue" | "retry" | `chapter-${number}`;
const transient = new Set(["route", "events", "paused", "shopping", "player", "kit"]);
// Only restore own data fields present on a newly constructed instance.
// Paths and transient input/audio flags are rebuilt, never persisted.
function fields(obj: object) {
  return Object.fromEntries(Object.entries(obj).filter(([key]) => !transient.has(key)));
}
export function encode(c: Campaign) {
  return JSON.stringify({ version: 1, state: fields(c), kit: fields(c.kit) }, (_, v) =>
    v instanceof Map ? [...v] : v instanceof Set ? [...v] : v === Infinity ? "@inf" : v,
  );
}
function hydrate(target: object, data: Record<string, unknown>) {
  for (const [k, original] of Object.entries(fields(target))) {
    const value = data[k];
    if (value === undefined) {
      if (
        [
          "burstX", "burstY", "burstTicks", "dashAt", "jumpHeld",
          "secrets",
          "called",
          "guardiansDown",
          "arena",
          "noiseUntil",
          "noiseRadius",
          "mods",
          "tracking",
          "escapeAt",
          "combo",
          "bladeUntil",
          "lastHit",
          "jobTime",
          "onJob",
          "jobsDone",
        ].includes(k) ||
        original === undefined
      )
        continue;
      throw Error("Incomplete snapshot");
    }
    if (typeof value === "number" && !Number.isFinite(value)) throw Error("Invalid number");
    if (original instanceof Map || original instanceof Set) {
      if (!Array.isArray(value)) throw Error("Invalid collection");
      Reflect.set(target, k, original instanceof Map ? new Map(value) : new Set(value));
    } else if (original && typeof original === "object" && !Array.isArray(original)) {
      hydrate(original, value as Record<string, unknown>);
    } else {
      if (
        original !== undefined &&
        (typeof original !== typeof value ||
          Array.isArray(original) !== Array.isArray(value) ||
          value === null)
      )
        throw Error("Invalid field");
      Reflect.set(target, k, value);
    }
  }
}
export function decode(raw: string): Campaign | undefined {
  try {
    const {
      version,
      state: s,
      kit,
    } = JSON.parse(raw, (key, v) => (v === "@inf" && (key === "mag" || key === "reserve") ? Infinity : v));
    if (
      version !== 1 ||
      s.mode !== "Campaign" ||
      !Object.hasOwn(presets, s.difficulty) ||
      !Number.isInteger(s.wave) ||
      s.wave < 1 ||
      s.wave > districts.length ||
      !Number.isSafeInteger(s.seed) ||
      typeof s.twoSlots !== "boolean" ||
      !["horde", "boss", "rescue", "extract"].includes(s.stage)
    )
      return;
    const c = new Campaign(s.mode, s.difficulty, s.seed, s.twoSlots, s.savedTier);
    if (
      !s.graham ||
      !kit?.perks ||
      !kit.weapons ||
      !s.zombies ||
      !s.graham.weapons ||
      !Number.isInteger(s.task) ||
      s.task < 0 ||
      s.task > 3
    )
      return;
    hydrate(c, s);
    if (!c.validMobility) return;
    for (const [weapon, n] of Object.entries(s.mastery ?? {}))
      if (Object.hasOwn(WEAPONS, weapon) && typeof n === "number" && Number.isSafeInteger(n) && n >= 0)
        c.mastery[weapon] = n;
    hydrate(c.kit, kit);
    if (
      !["case", "mission", "ally", "job"].includes(c.tracking) ||
      c.jobTime < 0 ||
      c.jobTime > 7 ||
      [...c.jobsDone].some((i) => !Number.isInteger(i) || i < 1 || i > c.wave) ||
      c.escapeAt < 0 ||
      !Number.isInteger(s.wave) ||
      new Set(c.graham.weapons).size !== c.graham.weapons.length ||
      c.kit.weapons.size !== c.graham.weapons.length ||
      !Number.isInteger(s.combo ?? 0) ||
      s.combo < 0 ||
      s.combo > 3 ||
      s.lockerAmmo.some(([w]: [string]) => c.graham.weapons.includes(w))
    )
      return;
    if (
      !Number.isInteger(c.guardiansDown) ||
      c.guardiansDown < 0 ||
      c.guardiansDown > 5 ||
      c.secrets.size > 5 ||
      [...c.secrets].some((i) => !Number.isInteger(i) || i < 1 || i > c.wave) ||
      [...c.kit.loaders, ...c.kit.barrels].some((w) => !Object.hasOwn(WEAPONS, w))
    )
      return;
    for (const [name, id] of c.mods) {
      if (
        !Object.hasOwn(WEAPONS, name) ||
        !["piercer", "suppressor", "coolant"].includes(id) ||
        name === "lightsaber" ||
        (id === "coolant") !== (name === "laser")
      )
        return;
      const w = WEAPONS[name as keyof typeof WEAPONS];
      if (id === "suppressor" && (w.pierce || w.pellets > 1)) return;
    }
    const p = c.graham;
    // Preserve old checkpoints saved with the original 100 HP cap.
    if (Number.isFinite(p.health) && p.health > MAX_HEALTH && p.health <= 100) p.health = MAX_HEALTH;
    if (
      !Number.isFinite(p.health) || !(p.health > 0 && p.health <= MAX_HEALTH) ||
      !Number.isFinite(p.x + p.y + p.angle + p.pitch) ||
      tileAt(p.x, p.y, c.world.grid) !== "0" ||
      !Number.isSafeInteger(c.bloodPoints) ||
      c.bloodPoints < 0 ||
      !c.kit.current ||
      p.weapons[p.equippedSlot] !== p.weaponType ||
      !p.weapons.every((w) => Object.hasOwn(WEAPONS, w) && c.kit.weapons.has(w))
    )
      return;
    for (const [id, g] of c.kit.weapons)
      if (!Object.hasOwn(WEAPONS, id) || !(g.mag >= 0 && g.reserve >= 0)) return;
    for (const id of [...c.kit.perks, ...c.offers]) if (!Object.hasOwn(perks, id)) return;
    for (const [id, z] of c.zombies)
      if (
        typeof id !== "string" ||
        !Number.isFinite(z.x + z.y + z.health) ||
        z.health <= 0 ||
        (z.latched !== undefined && (z.kind !== "leech" || !Number.isFinite(z.latched))) ||
        (z.action?.elevation !== undefined && !(z.action.elevation > 0 && z.action.elevation <= 1)) ||
        !Object.hasOwn(monsters, z.kind ?? "walker") ||
        (z.action && !Number.isFinite(z.action.at + z.action.dx + z.action.dy + z.action.duration))
      )
        return;
    if (
      !Number.isInteger(s.savedTier) ||
      s.savedTier < 1 ||
      s.savedTier > 3 ||
      c.zombies.size > c.rules.cap + 1 ||
      c.offers.length > 3 ||
      p.weapons.length > 16
    )
      return;
    if (c.wave !== districts.length && (c.stage === "rescue" || c.stage === "extract")) return;
    for (const [id, z] of c.zombies) {
      if (!id.startsWith("zombie-") && id !== c.guardian.id) return;
      if (z.elite && (id !== c.guardian.id || z.kind !== c.guardian.kind)) return;
      if (z.action?.attack && !["pulse", "salvo", "ram", "hook", "lunge", "stingers"].includes(z.action.attack)) return;
    }
    for (const [name, n] of c.ranks)
      if (!Object.hasOwn(WEAPONS, name) || !Number.isInteger(n) || n < 0 || n > 3) return;
    for (const [name, g] of s.lockerAmmo)
      if (!Object.hasOwn(WEAPONS, name) || !(g.mag >= 0 && g.reserve >= 0)) return;
    for (const [n, note] of c.intel) if (!Number.isInteger(n) || typeof note !== "string") return;
    for (const pt of [...c.projectiles, ...c.pools, ...c.bloodDrops])
      if (!Number.isFinite(pt.x + pt.y)) return;
    for (const shot of c.projectiles) {
      if (!Number.isFinite(shot.dx + shot.dy)) return;
      if (shot.height !== undefined && (!Number.isFinite(shot.height) || !shot.rise || !(shot.rise > 0 && shot.rise <= 1))) return;
    }
    for (const pool of c.pools) if (!Number.isFinite(pool.until)) return;
    for (const drop of c.bloodDrops)
      if (!Number.isSafeInteger(drop.value) || !Number.isFinite(drop.born)) return;
    if (c.stage === "boss" && !c.zombies.has(c.guardian.id)) return;
    return c;
  } catch {
    return;
  }
}
export function loadRun(slot: Slot = "continue") {
  try {
    const c = decode(localStorage.getItem(prefix + slot) ?? "");
    if (slot === "continue" && !c) return decode(localStorage.getItem(prefix + "retry") ?? "");
    if (slot.startsWith("chapter-") && slot !== "chapter-" + c?.wave) return;
    return c;
  } catch {
    return;
  }
}
export function storeRun(c: Campaign, checkpoint = false, chapter = false) {
  if (c.playtesting) return false;
  if (c.mode !== "Campaign" || c.finished) return false;
  try {
    const data = encode(c);
    if (chapter) localStorage.setItem(prefix + "chapter-" + c.wave, data);
    if (checkpoint) localStorage.setItem(prefix + "retry", data);
    localStorage.setItem(prefix + "continue", data);
    return true;
  } catch {
    return false;
  }
}
export function clearRun() {
  try {
    for (const s of ["retry", "continue"]) localStorage.removeItem(prefix + s);
  } catch {}
}
