import { achievements } from "./achievements";
import { WEAPONS } from "../../shared/weapons";
import type { Campaign } from "./Campaign";
export const defaults = {
  controls: "Auto",
  quality: "Medium",
  sensitivity: 100,
  vertical: 100,
  touchSize: 100,
  fireSize: 100,
  opacity: 100,
  leftHand: false,
  assist: false,
  autoFire: false,
  autoAmmo: false,
  autoReload: true,
  feedback: false,
  reticle: 100,
  shake: 100,
  master: 100,
  weapons: 100,
  enemies: 100,
  environment: 100,
  radio: 100,
  interface: 100,
  touchSprint: true,
  edgeTurn: true,
  zoomSpeed: 50,
  highContrast: false,
  fov: 68,
  invert: false,
  reduced: false,
  blood: true,
  toggleAim: false,
  toggleSprint: false,
  music: 75,
  effects: 90,
};
export function limits(key: string): [number, number] {
  if (key === "fov") return [55,95];
  if (key === "sensitivity" || key === "vertical") return [10,250];
  if (key === "zoomSpeed") return [10,100];
  if (key === "touchSize" || key === "fireSize") return [80,115];
  if (key === "reticle") return [60,165];
  return [key === "opacity" ? 35 : 0,100];
}
export const keys: Record<string, string> = {
  Forward: "KeyW",
  Back: "KeyS",
  Left: "KeyA",
  Right: "KeyD",
  Jump: "Space",
  Interact: "KeyE",
  Shove: "KeyV",
  Reload: "KeyR",
  Sprint: "ShiftLeft",
  Swap: "KeyQ",
  Aim: "KeyF",
};
export function readProfile(raw: string) {
  const data = {
    settings: { ...defaults },
    bindings: { ...keys },
    lifetime: {} as Record<string, number>,
    mastery: {} as Record<string, number>,
    records: {} as Record<string, number>,
    badges: [] as string[],
    training: "",
    tutorial: false,
    campaignTier: 1,
  };
  try {
    const value = JSON.parse(raw);
    if (value.version !== 2) return data;
    const options: Record<string, string[]> = {
      controls: ["Auto", "Mouse", "Touch"],
      quality: ["Low", "Medium", "High"],
    };
    for (const [k, v] of Object.entries(defaults)) {
      const n = value.settings?.[k];
      if (typeof n !== typeof v) continue;
      if (
        typeof n === "number" &&
        (!Number.isFinite(n) ||
          n < limits(k)[0] || n > limits(k)[1])
      )
        continue;
      if (typeof n === "string" && !options[k]?.includes(n)) continue;
      Object.assign(data.settings, { [k]: n });
    }
    if (value.bindings && !value.bindings.Shove)
      value.bindings.Shove = Array.from("VCXBGZHTYUIOP", (l) => "Key" + l).find(
        (code) => !Object.values(value.bindings).includes(code),
      );
    const codes = Object.keys(keys).map((k) => value.bindings?.[k]);
    if (codes.every(validKey) && new Set(codes).size === codes.length)
      Object.keys(keys).forEach((k, i) => (data.bindings[k] = codes[i]));
    for (const [k, v] of Object.entries(value.records ?? {}))
      if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) data.records[k] = v;
    for (const [k, n] of Object.entries(value.mastery ?? {}))
      if (typeof n === "number" && Number.isSafeInteger(n) && n > 0 && /^[a-z]+$/.test(k)) data.mastery[k] = n;
    for (const [k,n] of Object.entries(value.lifetime ?? {}))
      if (/^[a-z]+[.][a-z]+$/.test(k) && typeof n === "number" && Number.isSafeInteger(n) && n >= 0)
        data.lifetime[k] = n;
    if (Array.isArray(value.badges)) data.badges = value.badges.filter((b: unknown) => typeof b === "string");
    if (value.campaignTier === 2 || value.campaignTier === 3) data.campaignTier = value.campaignTier;
    if (typeof value.training === "string") data.training = value.training;
    data.tutorial = value.tutorial === true;
  } catch {}
  return data;
}
export function validKey(code: string) {
  return /^(Key[A-Z]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/.test(code);
}
const key = "sirens.profile";
export const profile = (() => {
  try {
    return readProfile(localStorage.getItem(key) ?? "");
  } catch {
    return readProfile("");
  }
})();
export function save() {
  try {
    localStorage.setItem(key, JSON.stringify({ ...profile, version: 2 }));
  } catch {}
}
function experience() {
  const xp = Object.values(profile.mastery).reduce((a, n) => a + n * 10, 0) + profile.badges.length * 100;
  const t = profile.lifetime;
  return xp + (t["all.kills"] ?? 0) * 2 + (t["all.heads"] ?? 0) * 3 +
    (t["all.bosses"] ?? 0) * 50 + (t["all.extractions"] ?? 0) * 150;
}
export function logShot(shot: NonNullable<ReturnType<Campaign["fire"]>>) {
  const t = profile.lifetime;
  for (const key of [shot.weaponType, "all"]) {
    const add = (stat: string, n = 1) => {
      const id = key + "." + stat;
      t[id] = (t[id] ?? 0) + n;
    };
    add("shots");
    if (shot.hit) add("hits");
    for (const hit of shot.impacts) {
      add("damage", Math.round(hit.damage * 100));
      if (hit.head) add("heads");
      if (hit.lethal) {
        add("kills");
        if (hit.boss) add("bosses");
      }
    }
  }
}
export function serviceRecord() {
  const t = profile.lifetime;
  return Object.keys(WEAPONS).map(w => {
    const n = (s: string) => t[w + "." + s] ?? 0;
    const kills = n("kills");
    const title = kills >= 100 ? "Veteran" : kills >= 30 ? "Expert" : kills >= 10 ? "Trained" : "Rookie";
    return w.toUpperCase() + " · " + title + " · " + kills + " kills · " + n("heads") + " heads · " +
      n("bosses") + " bosses · " + Math.round(n("damage") / 100) + " damage · " +
      (n("shots") ? Math.round(100 * n("hits") / n("shots")) + "%" : "—");
  }).join("\n");
}
export function rank() {
  return 1 + Math.floor(experience() / 500);
}
export function career() {
  return "Rank " + rank() + " · " + experience() + " XP";
}
export function trackMastery(run: Campaign) {
  let changed = false;
  for (const [name, n] of Object.entries(run.mastery))
    if (n > (profile.mastery[name] ?? 0)) {
      profile.mastery[name] = n;
      changed = true;
    }
  const earned = achievements(run).filter(([name,,met]) => met && !profile.badges.includes(name));
  for (const [name] of earned) profile.badges.push(name);
  if (changed || earned.length) save();
  return earned.map(([name]) => name);
}
export function record(run: Campaign) {
  const unlocked = trackMastery(run);
  const t = profile.lifetime;
  if (run.stage === "cleared") {
    t["all.extractions"] = (t["all.extractions"] ?? 0) + 1;
    if (run.guardiansDown === 5) t["all.fastest"] = Math.min(t["all.fastest"] ?? Infinity, run.time);
  }
  if (run.mode !== "Campaign") t["all.wave"] = Math.max(t["all.wave"] ?? 0, run.wave);
  const label =
    run.mode +
    (run.plus ? " +" : "") +
    " " +
    run.difficulty +
    (run.mode === "Survival" && run.mapIndex ? " · " + run.world.name : "") +
    (run.twoSlots ? " · 2 slots" : "") +
    (run.mode === "Daily" ? " " + (run.seed - 100000000) : "");
  const best = (profile.records[label] = Math.max(profile.records[label] ?? 0, run.graham.points));
  save();
  const s = run.stats;
  return (
    (unlocked.length ? "Unlocked · " + unlocked.join(", ") + "\n" : "") + career() + "\n" + label +
    (run.mode === "Campaign" ? " · Level " : " · Wave ") +
    run.wave +
    " · " +
    run.time +
    "s · " +
    run.graham.kills +
    " kills · Best " +
    best +
    "\n" +
    run.graham.points +
    " pts = " +
    s.base +
    " base + " +
    s.skill +
    " skill + " +
    s.side +
    " side + " +
    s.finish +
    " finish\n" +
    run.accuracy +
    "% accuracy · " +
    s.damage +
    " damage taken · " +
    s.best +
    " streak\n" +
    (s.heads < 3
      ? "Aim just above eye level for critical hits."
      : "Switch weapons between kills for bonus points.")
  );
}
