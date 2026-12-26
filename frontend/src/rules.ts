export const MAX_HEALTH = 50;
export const presets = {
  Story: { toughness: 1, groups: [4, 4, 5, 6, 7], cap: 6, hurt: 0.75 },
  Standard: { toughness: 1.25, groups: [6, 9, 10, 11, 12], cap: 10, hurt: 1 },
  Nightmare: { toughness: 1.4, groups: [8, 12, 13, 15, 16], cap: 12, hurt: 1.35 },
};
export type Difficulty = keyof typeof presets;
export type Mode = "Campaign" | "Survival" | "Daily";
export const sites = { relay: { x: 25.5, y: 7.5 } };
export const monsters = {
  crawler: { hp: 2, speed: 1.84, height: 0.8, width: 1.05 },
  stalker: { hp: 3, speed: 1.58, height: 1.02, width: 0.79 },
  leech: { hp: 2, speed: 1.47, height: 0.86, width: 0.89 },
  plated: { hp: 4, speed: 1.05, height: 1.04, width: 1.14 },
  howler: { hp: 3, speed: 1.25, height: 1.12, width: 0.86 },
  volatile: { hp: 3, speed: 1.32, height: 0.96, width: 1.2 },
  walker: { hp: 2, speed: 1.05, height: 1, width: 1 },
  runner: { hp: 2, speed: 1.65, height: 0.88, width: 0.78 },
  brute: { hp: 9, speed: 0.87, height: 1.28, width: 1.45 },
  spitter: { hp: 3, speed: 1.1, height: 1.08, width: 0.74 },
  dredger: { hp: 30, speed: 1.2, height: 1.35, width: 1.32 },
  mimic: { hp: 32, speed: 1.92, height: 1.08, width: 0.95 },
  boss: { hp: 48, speed: 1.35, height: 1.15, width: 1.3 },
};
export type Kind = keyof typeof monsters;
export function seedFor(mode: Mode, date = new Date()) {
  return mode === "Daily"
    ? Number(date.toISOString().slice(0, 10).replaceAll("-", "")) + 100000000
    : Math.floor(Math.random() * 2 ** 31);
}

export const districts = [
  { name: "West Gate", x: 2.5, y: 7.5, brief: "Clear the streets and restart the gate breaker." },
  {
    name: "South Market",
    x: 8.5,
    y: 29.5,
    brief: "Shop ahead. Hold the supply beacon for 6s and clear the market.",
  },
  {
    name: "Blackwater Docks",
    x: 8.5,
    y: 29.5,
    brief: "Recover the manifest, start the cargo crane and free the dock crew.",
  },
  {
    name: "Project Helix",
    x: 16.5,
    y: 25.5,
    brief: "Override lockdown and copy the research. Louis has salvaged a flight suit.",
  },
  { name: "Citadel", x: 22.5, y: 16.5, brief: "Disable three towers. Destroy the Siren and extract Meghan." },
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

export function monsterSize(kind: Kind, elite = false) {
  const shape = monsters[kind];
  return elite ? { height: shape.height * 1.18, width: shape.width * 1.35 } : shape;
}
