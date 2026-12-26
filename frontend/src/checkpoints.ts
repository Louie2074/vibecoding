import { Campaign } from "./Campaign";
import { perks } from "./kit";
import { districts, presets, monsters } from "./rules";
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
    if (value === undefined) continue;
    if (original instanceof Map || original instanceof Set) {
      if (!Array.isArray(value)) throw Error("Invalid collection");
      Reflect.set(target, k, original instanceof Map ? new Map(value) : new Set(value));
    } else if (original && typeof original === "object" && !Array.isArray(original)) {
      hydrate(original, value as Record<string, unknown>);
    } else {
      if (
        original !== undefined &&
        (typeof original !== typeof value || Array.isArray(original) !== Array.isArray(value) || value === null)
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
    for (const [weapon, n] of Object.entries(s.mastery ?? {}))
      if (Object.hasOwn(WEAPONS, weapon) && typeof n === "number" && Number.isSafeInteger(n) && n >= 0)
        c.mastery[weapon] = n;
    hydrate(c.kit, kit);
    const p = c.graham;
    if (
      !(p.health > 0 && p.health <= 100) ||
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
        !Object.hasOwn(monsters, z.kind ?? "walker") ||
        (z.action && !Number.isFinite(z.action.at + z.action.dx + z.action.dy + z.action.duration))
      )
        return;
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
