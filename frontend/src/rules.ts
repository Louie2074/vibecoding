export const presets = {
  Story: { groups: [4, 4, 6], cap: 6, hurt: 0.75 },
  Standard: { groups: [4, 6, 8], cap: 8, hurt: 1 },
  Nightmare: { groups: [6, 8, 10], cap: 10, hurt: 1.35 },
};
export type Difficulty = keyof typeof presets;
export type Mode = "Campaign" | "Survival" | "Daily";
export const sites = { locker: { x: 8.5, y: 16.5 }, relay: { x: 25.5, y: 7.5 } };
export const monsters = {
  walker: { hp: 2, speed: 1.05, height: 1, width: 1 },
  runner: { hp: 2, speed: 1.65, height: 0.88, width: 0.78 },
  brute: { hp: 9, speed: 0.87, height: 1.28, width: 1.45 },
  spitter: { hp: 3, speed: 1.1, height: 1.08, width: 0.74 },
  boss: { hp: 48, speed: 1.35, height: 1.15, width: 1.3 },
};
export type Kind = keyof typeof monsters;
export function seedFor(mode: Mode, date = new Date()) {
  return mode === "Daily"
    ? Number(date.toISOString().slice(0, 10).replaceAll("-", "")) + 100000000
    : Math.floor(Math.random() * 2 ** 31);
}

export const districts = [
  { name: "West Gate", x: 2.5, y: 7.5, brief: "Find Ben for armor, then clear the entry street." },
  { name: "South Market", x: 8.5, y: 29.5, brief: "The Blood Shop is straight ahead. Doug has medical supplies." },
  { name: "Midtown", x: 22.5, y: 16.5, brief: "Find Louis for flight, then clear the last horde." },
];
export const unlockTier: Record<string, number> = {
  flechette: 2,
  marksman: 2,
  hurricane: 2,
  lightsaber: 2,
  lmg: 3,
  railgun: 3,
  laser: 3,
  shredder: 3,
};
