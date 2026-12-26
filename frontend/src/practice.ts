import { WEAPONS, weaponStats } from "../../shared/weapons";
import { perks, type Perk } from "./kit";

export type PracticeKit = {
  boss: boolean;
  weapons: { name: string; rank: number; loader: boolean; barrel: boolean; mod: string }[];
  perks: Perk[];
  armor: number;
  suit: boolean;
};

export function practiceControls(form: HTMLFormElement) {
  const select = (label: string, parent: HTMLElement) => {
    const row = document.createElement("label");
    row.textContent = label;
    const input = document.createElement("select");
    row.append(input);
    parent.append(row);
    return input;
  };
  const check = (label: string, parent: HTMLElement) => {
    const row = document.createElement("label");
    row.textContent = label;
    const input = document.createElement("input");
    input.type = "checkbox";
    row.append(input);
    parent.append(row);
    return input;
  };
  const area = form.querySelector<HTMLElement>("#practice-kit")!;
  const weapons = ["Primary", "Secondary"].map((title, i) => {
    const gun = select(title, area);
    if (i) gun.add(new Option("None", ""));
    for (const name of Object.keys(WEAPONS)) gun.add(new Option(name.toUpperCase(), name));
    gun.value = i ? "" : "pistol";
    const panel = document.createElement("details");
    panel.innerHTML = "<summary>" + title + " upgrades</summary>";
    area.append(panel);
    const rank = select("Damage", panel);
    for (let n = 0; n <= 3; n++) rank.add(new Option(n ? "Tier " + n : "Base", String(n)));
    const mod = select("Attachment", panel);
    const loader = check("Speed loader", panel);
    const barrel = check("Long barrel", panel);
    const refresh = () => {
      panel.hidden = !gun.value;
      const w = weaponStats(gun.value || "pistol");
      const firearm = Number.isFinite(w.mag);
      mod.replaceChildren(new Option("None", ""));
      if (firearm) mod.add(new Option("Piercing rounds", "piercer"));
      if (firearm && w.pellets === 1 && !w.pierce) mod.add(new Option("Suppressor", "suppressor"));
      if (gun.value === "laser") mod.add(new Option("Heat sink", "coolant"));
      mod.parentElement!.hidden = mod.length === 1;
      for (const input of [loader, barrel]) {
        input.parentElement!.hidden = !firearm;
        if (!firearm) input.checked = false;
      }
    };
    refresh();
    gun.onchange = () => {
      refresh();
      const [first, second] = weapons;
      if (first.gun.value === second.gun.value) {
        second.gun.value = "";
        second.refresh();
      }
      for (const o of Array.from(second.gun.options)) o.disabled = o.value === first.gun.value;
    };
    return {
      gun,
      refresh,
      read: () => ({
        name: gun.value,
        rank: Number(rank.value),
        mod: mod.value,
        loader: loader.checked,
        barrel: barrel.checked,
      }),
    };
  });
  weapons[0].gun.onchange!(new Event("change"));
  const extras = document.createElement("details");
  extras.innerHTML = "<summary>Armor, flight suit & perks</summary>";
  area.append(extras);
  const armor = select("Armor", extras);
  for (const n of [-1, 0, 25, 50, 75]) armor.add(new Option(n < 0 ? "Default" : String(n), String(n)));
  const suit = check("Flight suit", extras);
  const choices = (Object.keys(perks) as Perk[])
    .filter((id) => !["credit", "armor", "medic"].includes(id))
    .map((id) => ({ id, box: check(perks[id], extras) }));
  return (boss: boolean): PracticeKit => ({
    boss,
    weapons: weapons.map((w) => w.read()).filter((w) => w.name),
    armor: Number(armor.value),
    suit: suit.checked,
    perks: choices.filter((c) => c.box.checked).map((c) => c.id),
  });
}
