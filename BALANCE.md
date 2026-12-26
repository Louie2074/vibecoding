# Balance and verification

Run `node --import tsx frontend/test/routes.mjs` from the repository root.
The harness uses normal movement, line of sight, pickups and firing. It
automatically aims at visible targets every five ticks, chooses armor when
available, and mostly stands still in fights. It does not model human accuracy,
discovery, distraction, kiting or the time spent choosing an upgrade.

## Difficulty and movement

With the same Standard seed 42, the prepared rifle route previously extracted in 115 seconds with zero health lost. After tuning it took 133 seconds and lost 25 health. Body shots alone with the pistol previously cleared in 141 seconds and now ended in defeat in chapter five. These bots mostly stand still. They do not use the new sprint leap or air dash.

Run `node --import tsx frontend/test/balance.mjs` for 240 trials. The default aim stays level. Weak-point runs adjust pitch to target the head. They represent an idealized upper bound. Prepared runs purchase upgrades and armor, jump and shove on telegraphs, and restore checkpoints. Means include losses. Success means extraction in Campaign or wave seven in the other modes. Daily uses synthetic seeds and difficulty overrides here. Live Daily always uses Standard.

Mode | Difficulty | Route | Success / 12 | Time | Damage | Rounds | BP spent | BP credited | Boss time | Groups | Longest empty | Accuracy
---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:
Campaign | Story | pistol | 12 | 121.1 | 84.6 | 209.7 | 0 | 705.8 | 46.2 | 18.3 | 7.6 | 100
Survival | Story | pistol | 11 | 100.1 | 159.5 | 239.8 | 0 | 1375.5 | 14.7 | 12.6 | 2 | 100
Daily | Story | pistol | 11 | 95.1 | 154.3 | 232.3 | 0 | 1308.8 | 13.4 | 17.3 | 2 | 100
Campaign | Standard | pistol | 2 | 101.8 | 237.1 | 276.9 | 0 | 782.5 | 39.4 | 13 | 2.9 | 100
Survival | Standard | pistol | 0 | 88.5 | 224.5 | 224.6 | 0 | 1094.4 | 8.1 | 5.2 | 2 | 100
Daily | Standard | pistol | 1 | 90.3 | 212.5 | 235.2 | 0 | 1008.5 | 8.5 | 9.1 | 2 | 100
Campaign | Standard | shotgun | 0 | 79.9 | 169.3 | 129.5 | 45 | 515 | 33.2 | 7 | 2 | 100
Campaign | Standard | rifle | 0 | 72.8 | 178.4 | 134.8 | 55 | 518.3 | 29.4 | 11 | 2 | 100
Campaign | Standard | smg | 5 | 121.3 | 227.9 | 375.3 | 35 | 891.7 | 49.9 | 13.8 | 4.3 | 100
Campaign | Standard | laser | 3 | 108.3 | 235.9 | 95.7 | 100 | 861.7 | 44.5 | 12.8 | 3.4 | 100
Campaign | Standard | lightsaber | 8 | 140.6 | 269.9 | 36 | 80 | 1033.3 | 35.1 | 9.7 | 5.7 | 100
Campaign | Standard | detour | 2 | 113.3 | 247.3 | 299.8 | 0 | 843.3 | 45.8 | 12.3 | 2.9 | 100
Campaign | Nightmare | pistol | 0 | 32.1 | 122.4 | 92.9 | 0 | 272.5 | 7.5 | 7 | 1.1 | 100
Survival | Nightmare | pistol | 0 | 39.1 | 119.7 | 100.8 | 0 | 625.8 | 0 | 2.4 | 2 | 100
Daily | Nightmare | pistol | 0 | 38.2 | 117.8 | 101.1 | 0 | 421.7 | 0 | 4.2 | 2 | 100
Campaign | Nightmare | prepared | 8 | 130.4 | 129.5 | 242 | 416.3 | 1042.8 | 41.9 | 12.8 | 5.6 | 99.4
Campaign | Standard | pistol (weak points) | 12 | 122 | 118.9 | 239.5 | 0 | 1119.3 | 36.8 | 19.3 | 7.6 | 100
Campaign | Standard | rifle (weak points) | 12 | 121.2 | 103.7 | 167 | 55 | 1137.4 | 40.9 | 27.8 | 7.6 | 100
Campaign | Standard | shotgun (weak points) | 12 | 133.7 | 165.7 | 200.6 | 45 | 1146.8 | 37.5 | 14.2 | 7.6 | 100
Campaign | Nightmare | prepared (weak points) | 12 | 118.9 | 0 | 145.3 | 430 | 1371.6 | 28.4 | 32 | 7.6 | 100

Times are simulation seconds. Damage is health lost after armor. Rounds exclude beam ticks and melee. BP credited includes direct grants and excludes uncollected drops. Boss time sums all guardian phases. Groups count transitions from zero to one or more living enemies. Longest empty measures the longest continuous interval without enemies including transit before extraction. Accuracy is the percentage of attacks hitting any target. The bot uses exact aim, so these numbers substantially overstate human accuracy.

## Base weapon reference

Weapon | BP | Hit | Attacks/s | Burst DPS | Sustained DPS | Mag + reserve | Reload s | Range m | Spread rad | Role
---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---
laser | 100 | 0.4 | 20.00 | 8.00 | 4.00 | ∞ | 0 | 14 | 0.045 | Beam · overheats in 2s
pistol | 0 | 1 | 4.00 | 4.00 | 2.86 | 12 + ∞ | 1.2 | 9 | 0.11 | Starter · unlimited reserve
smg | 35 | 0.8 | 10.00 | 8.00 | 5.11 | 30 + 90 | 1.7 | 8 | 0.15 | Rapid fire
shotgun | 45 | 0.656 × 7 | 1.33 | 6.12 | 3.53 | 6 + 18 | 0.55 | 5 | 0.255 | Seven pellets · shell reload
rifle | 55 | 1.6 | 2.22 | 3.56 | 2.81 | 15 + 45 | 1.8 | 12 | 0.07 | Long range
lightsaber | 80 | 3 | 2.63 | 7.89 | 7.89 | ∞ | 0 | 2.4 | 0.55 | Melee · unlimited
revolver | 25 | 1.6 | 2.38 | 3.81 | 2.42 | 6 + 42 | 1.45 | 10 | 0.09 | Heavy six-shooter
machinepistol | 30 | 0.64 | 12.50 | 8.00 | 4.92 | 20 + 100 | 1 | 6 | 0.16 | Close-range automatic
sawedoff | 40 | 0.92 × 9 | 2.94 | 24.35 | 8.36 | 2 + 26 | 1.3 | 4 | 0.35 | Wide fan · twin barrels
carbine | 50 | 1.12 | 5.56 | 6.22 | 4.66 | 24 + 96 | 1.45 | 11 | 0.095 | Fast mid-range fire
flechette | 60 | 0.8 × 5 | 2.08 | 8.33 | 5.88 | 8 + 32 | 1.6 | 8 | 0.12 | Tight five-dart volley
marksman | 65 | 3.2 | 1.43 | 4.57 | 3.53 | 8 + 32 | 1.65 | 19 | 0.04 | Precision · 19 m reach
hurricane | 70 | 0.72 | 15.38 | 11.08 | 6.99 | 50 + 150 | 1.9 | 8 | 0.13 | Ultra-fast · 50 round drum
lmg | 85 | 1.28 | 8.33 | 10.67 | 8.23 | 90 + 180 | 3.2 | 12 | 0.125 | Sustained fire · 90 rounds
railgun | 95 | 4.8 | 0.87 | 4.17 | 2.84 | 4 + 20 | 2.15 | 24 | 0.035 | Pierces a line of enemies
shredder | 110 | 0.68 × 6 | 3.85 | 15.69 | 9.88 | 16 + 64 | 2.45 | 6 | 0.21 | Automatic · six pellets

DPS assumes every pellet hits a single target. Sustained is a conservative estimate using magazine firing time plus full reload, including six shell loads for shotgun. The laser estimate assumes a full overheat and lockout. The blade excludes its combo. Spread is the angular targeting tolerance for single rounds or half the pellet fan. Body width adds tolerance. Unmodified firearms share a camera kick of 0.018 radians per shot or 0.008 while aiming, capped at 0.05. The beam and blade have no kick. Movement multipliers are shared across weapons. Three shop damage tiers each add 35% base gun damage, 15% for the laser or 50% for the blade. Loaders cut reload time by 20%, extended barrels add 25% reach. Piercing rounds bypass body armor. Suppressors reduce hearing radius to 2 m. The heat sink shortens lockout to 1.5s and increases passive cooling by 50%.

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

The saber retains its base melee damage and cooldown. Its third chained strike adds 2 damage for 0.6 stamina. Its alternating cuts follow
camera-space poses in `frontend/src/game/saberMotion.ts`. Reduced motion shortens
the arc and removes the trail. The new ignite, hum, slash and strike MP3s are
original effects generated with Sound for this game.
