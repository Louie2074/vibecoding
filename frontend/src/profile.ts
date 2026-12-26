import type { Campaign } from "./Campaign";
export const defaults = {
  controls: "Auto",
  quality: "Medium",
  sensitivity: 100,
  fov: 68,
  invert: false,
  reduced: false,
  toggleAim: false,
  toggleSprint: false,
  music: 75,
  effects: 90,
};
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
    records: {} as Record<string, number>,
    badges: [] as string[],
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
          n < (k === "fov" ? 55 : k === "sensitivity" ? 10 : 0) ||
          n > (k === "fov" ? 95 : k === "sensitivity" ? 250 : 100))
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
    if (Array.isArray(value.badges)) data.badges = value.badges.filter((b: unknown) => typeof b === "string");
    if (value.campaignTier === 2 || value.campaignTier === 3) data.campaignTier = value.campaignTier;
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
export function record(run: Campaign) {
  const label =
    run.mode +
    " " +
    run.difficulty +
    (run.twoSlots ? " · 2 slots" : "") +
    (run.mode === "Daily" ? " " + (run.seed - 100000000) : "");
  const best = (profile.records[label] = Math.max(profile.records[label] ?? 0, run.graham.points));
  const earned = [
    run.stage === "cleared" ? "Rescuer" : "",
    run.stats.heads >= 5 ? "Sharpshooter" : "",
    run.stats.best >= 5 ? "Unstoppable" : "",
    run.wave >= 6 ? "Last survivor" : "",
  ];
  profile.badges = [...new Set([...profile.badges, ...earned.filter(Boolean)])];
  save();
  const s = run.stats;
  return (
    label +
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
