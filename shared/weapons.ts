export const WEAPONS = {
  pistol: { damage: 1, cooldown: 0.25, range: 9, spread: 0.11, color: 0xe5eee3 },
  smg: { damage: 1, cooldown: 0.1, range: 8, spread: 0.15, color: 0xd5bd70 },
  shotgun: { damage: 0.82, cooldown: 0.75, range: 5, spread: 0.255, color: 0xd08b4f },
  rifle: { damage: 2, cooldown: 0.45, range: 12, spread: 0.07, color: 0x76a2a0 },
  lightsaber: { damage: 3, cooldown: 0.38, range: 2.4, spread: 0.55, color: 0x5ce1ff },
  laser: { damage: 0.85, cooldown: 0.05, range: 14, spread: 0.045, color: 0xff4a2a },
} as const;

export const PICKUP_RADIUS = 1.1;

export function weaponStats(type?: string) {
  return type && Object.hasOwn(WEAPONS, type)
    ? WEAPONS[type as keyof typeof WEAPONS]
    : WEAPONS.pistol;
}
