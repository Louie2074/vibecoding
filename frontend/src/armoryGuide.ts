import { WEAPONS, weaponStats } from "../../shared/weapons";
import { unlockTier } from "./rules";

// Compare the unmodified weapon data used by Campaign and Kit.
export function weaponGuide(name: string) {
  const w = weaponStats(name);
  const firearm = Number.isFinite(w.mag);
  const damage = w.damage * w.pellets;
  const mods =
    name === "laser"
      ? "Heat sink"
      : !firearm
        ? "Blade perks only"
        : "Loader + barrel + " + (w.pellets === 1 && !w.pierce ? "piercer or suppressor" : "piercer");
  return {
    title: name.toUpperCase(),
    detail: w.detail,
    gate: w.cost ? w.cost + " BP · Tier " + (unlockTier[name] ?? 1) : "Starter",
    mods,
    stats: [
      ["Full hit", +damage.toFixed(2), 11],
      ["Attacks/s", +(1 / w.cooldown).toFixed(1), 20],
      ["Burst DPS", +(damage / w.cooldown).toFixed(1), 31],
      ["Reach (m)", w.range, 24],
    ] as const,
    reload: firearm
      ? w.mag + " rounds · " + w.reload + "s" + (name === "shotgun" ? " per shell" : " reload")
      : name === "laser"
        ? "2s heat limit"
        : "No reload",
  };
}
export function armoryGuide(root: HTMLElement) {
  root.replaceChildren();
  for (const [i, initial] of ["pistol", "rifle"].entries()) {
    const column = document.createElement("div");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Compare weapon " + (i + 1));
    for (const id of Object.keys(WEAPONS))
      select.add(new Option(id.toUpperCase(), id, false, id === initial));
    const info = document.createElement("div");
    const update = () => {
      const card = weaponGuide(select.value);
      info.replaceChildren();
      const line = (text: string) => {
        const el = document.createElement("p");
        el.textContent = text;
        info.append(el);
      };
      line(card.gate);
      line(card.detail);
      for (const [name, value, max] of card.stats) {
        line(name + " · " + value);
        const bar = document.createElement("meter");
        bar.max = max;
        bar.value = value;
        bar.setAttribute("aria-label", name);
        info.append(bar);
      }
      line(card.reload);
      line(card.mods);
    };
    select.onchange = update;
    update();
    column.append(select, info);
    root.append(column);
  }
}
