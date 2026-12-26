# Balance and verification

Run `node --import tsx frontend/test/routes.mjs` from the repository root.
The harness uses normal movement, line of sight, pickups and firing. It
automatically aims at visible targets every five ticks, chooses armor when
available, and mostly stands still in fights. It does not model human accuracy,
discovery, distraction, kiting or the time spent choosing an upgrade.

## Standard campaign, seed 42

| Five-map route | Result | Seconds | Damage received | Score |
| --- | --- | ---: | ---: | ---: |
| Pistol | Extracted with 76 HP | 138 | 184 | 1580 |
| Blood Shop shotgun | Extracted with 80 HP | 154 | 294 | 1560 |
| Rifle | Extracted with 97 HP | 131 | 152 | 1604 |
| Side objective detour | Extracted with 97 HP | 141 | 207 | 1635 |

Standard now spawns 6, 9, 10, 11 and 12 regular enemies before the respective bosses.
The first horde starts after 0.7 seconds. Later waves allow two seconds to regroup.
Distant enemies close the gap faster, then slow to attack speed in sight within seven meters.
The shotgun and rifle routes use earned BP to buy their weapons.
The same seed in endless Standard reached wave seven with 100 HP and 1,263 points.
The test stops there. Repeat on other seeds before drawing balance conclusions.

## Tuning map

- `frontend/src/rules.ts` defines groups, simultaneous enemy caps, damage multipliers,
  monster sizes and speeds, sites and seeds. Campaign totals are 26, 48 and 64 before reinforcements.
- `frontend/src/kit.ts` handles reloads, stamina
  and perks. Only reserve pistol ammo is unlimited among guns. A shell enters
  the shotgun only when its individual reload completes.
- `shared/weapons.ts` defines shop prices, ammo, damage, cooldown, range and spread. Shotgun damage
  is per pellet. Seven rays can hit separate visible targets. Headshots give
  2× damage, or 1.3× against the boss. Shots fired, including melee swings,
  count once toward accuracy even if multiple enemies are hit.
- `frontend/src/Campaign.ts` owns the director, interactions, attacks and scoring.
  Base points are 10 per ordinary kill plus 50 per district guardian and 100 for the Siren. A lethal headshot earns
  5 extra, switching weapons between kills earns 3, and the five-second streak
  adds up to 8 per kill. The locker and relay award 30 and 50 once. Extraction
  adds 100, remaining health and at most 30 time points. Pauses and upgrade
  choices stop simulation time. Survival scores continue across waves.
- `frontend/src/profile.ts` stores versioned preferences, badges and records.
  Daily seeds derive from UTC date plus a version offset. There is no online
  ranking or server validation.
- Existing meshes, textures and soundtrack remain in use. The new step, landing
  and reload cues are synthesized in the browser. Street bands, site lights,
  hazards and minimap markers are procedural.

## Human playtest

1. Can a first-time player find Ben and get through the first wave without coaching?
2. Does the risk of the locker and relay feel worth taking compared with a direct run?
3. Which warning, control or hit felt hard to understand on a phone?

Measure time to first extraction with real players before tuning to the 6–10 minute
goal. Inspect the health and weapon display at small widths. Try denying pointer
lock, switching to a mouse on a touchscreen computer and returning after a tab switch.

The saber uses its existing melee damage and cooldown. Its alternating cuts follow
camera-space poses in `frontend/src/game/saberMotion.ts`. Reduced motion shortens
the arc and removes the trail. The new ignite, hum, slash and strike MP3s are
original effects generated with Sound for this game.
