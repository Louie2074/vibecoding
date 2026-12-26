function weapon(
  cost: number,
  detail: string,
  damage: number,
  cooldown: number,
  range: number,
  spread: number,
  color: number,
  mag: number,
  reserve: number,
  reload: number,
  pellets = 1,
  pierce = false,
) {
  return {
    cost,
    detail,
    damage,
    cooldown,
    range,
    spread,
    color,
    mag,
    reserve,
    reload,
    pellets,
    pierce,
  };
}
export const WEAPONS = {
  laser: weapon(100, "Beam · overheats in 2s", 0.4, 0.05, 14, 0.045, 0xff4a2a, Infinity, Infinity, 0),
  pistol: weapon(0, "Starter · unlimited reserve", 1, 0.25, 9, 0.11, 0xe5eee3, 12, Infinity, 1.2),
  smg: weapon(35, "Rapid fire", 0.8, 0.1, 8, 0.15, 0xd5bd70, 30, 90, 1.7),
  shotgun: weapon(45, "Seven pellets · shell reload", 0.656, 0.75, 5, 0.255, 0xd08b4f, 6, 18, 0.55, 7),
  rifle: weapon(55, "Long range", 1.6, 0.45, 12, 0.07, 0x76a2a0, 15, 45, 1.8),
  lightsaber: weapon(80, "Melee · unlimited", 3, 0.38, 2.4, 0.55, 0x5ce1ff, Infinity, Infinity, 0, 1, true),
  revolver: weapon(25, "Heavy six-shooter", 1.6, 0.42, 10, 0.09, 0xf3aa57, 6, 42, 1.45),
  machinepistol: weapon(30, "Close-range automatic", 0.64, 0.08, 6, 0.16, 0xf880a4, 20, 100, 1),
  sawedoff: weapon(40, "Wide fan · twin barrels", 0.92, 0.34, 4, 0.35, 0xee7254, 2, 26, 1.3, 9),
  carbine: weapon(50, "Fast mid-range fire", 1.12, 0.18, 11, 0.095, 0x92ef87, 24, 96, 1.45),
  flechette: weapon(60, "Tight five-dart volley", 0.8, 0.48, 8, 0.12, 0x70dfef, 8, 32, 1.6, 5),
  marksman: weapon(65, "Precision · 19 m reach", 3.2, 0.7, 19, 0.04, 0xffcf58, 8, 32, 1.65),
  hurricane: weapon(70, "Ultra-fast · 50 round drum", 0.72, 0.065, 8, 0.13, 0xce8cff, 50, 150, 1.9),
  lmg: weapon(85, "Sustained fire · 90 rounds", 1.28, 0.12, 12, 0.125, 0x98bc63, 90, 180, 3.2),
  railgun: weapon(95, "Pierces a line of enemies", 4.8, 1.15, 24, 0.035, 0x55bcff, 4, 20, 2.15, 1, true),
  shredder: weapon(110, "Automatic · six pellets", 0.68, 0.26, 6, 0.21, 0xff5577, 16, 64, 2.45, 6),
};
export function weaponStats(type?: string) {
  return type && Object.hasOwn(WEAPONS, type) ? WEAPONS[type as keyof typeof WEAPONS] : WEAPONS.pistol;
}
