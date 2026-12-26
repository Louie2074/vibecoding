# Balance and verification

Run `node --import tsx frontend/test/routes.mjs` from the repository root.
The harness uses normal movement, line of sight, pickups and firing. It
automatically aims at visible targets every five ticks, chooses armor when
available, and mostly stands still in fights. It does not model human accuracy,
discovery, distraction, kiting or the time spent choosing an upgrade.

## Difficulty and movement

Standard level-aim pistol runs took a mean 283 health damage across seeds 1–12, up from 237.1 before the pack changes. Three runs extracted, up from two. Earlier arrivals also let precise shooters clear some routes faster. Prepared Nightmare runs with level aim took 170.8 seconds on average versus 130.4 previously. The extra enemies pay bounties which the prepared bot can spend on supplies. No route uses the flight suit. Separate combat tests exercise aerial attacks.

Run `node --import tsx frontend/test/balance.mjs` for 240 trials. The default aim stays level. Weak-point runs adjust pitch to target the head. They represent an idealized upper bound. Prepared runs purchase upgrades and armor, jump and shove on telegraphs, and restore checkpoints. Means include losses. Success means extraction in Campaign or wave seven in the other modes. Daily uses synthetic seeds and difficulty overrides here. Live Daily always uses Standard.

Mode | Difficulty | Route | Success / 12 | Time | Damage | Rounds | BP spent | BP credited | Boss time | Groups | Longest empty | Accuracy
---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:
Campaign | Story | pistol | 12 | 124 | 89.3 | 210.1 | 0 | 709.1 | 46.7 | 17 | 7.6 | 100
Survival | Story | pistol | 7 | 90.1 | 214.5 | 204.8 | 0 | 1259.5 | 10.6 | 7.7 | 2 | 100
Daily | Story | pistol | 9 | 97.5 | 204.5 | 239.4 | 0 | 1389.7 | 14.3 | 16 | 2 | 100
Campaign | Standard | pistol | 3 | 107.9 | 283 | 288.3 | 0 | 829.1 | 41.2 | 8.3 | 3.4 | 100
Survival | Standard | pistol | 1 | 64.9 | 186.7 | 163 | 0 | 931.1 | 2.7 | 4.2 | 2 | 100
Daily | Standard | pistol | 0 | 63.3 | 177.6 | 163.5 | 0 | 762.9 | 2.4 | 6.8 | 2 | 100
Campaign | Standard | shotgun | 1 | 108 | 233.2 | 203.5 | 45 | 765 | 42.7 | 5.9 | 2.5 | 100
Campaign | Standard | rifle | 0 | 75.6 | 182.2 | 131.8 | 55 | 543.8 | 30.4 | 7.2 | 2 | 100
Campaign | Standard | smg | 2 | 118.3 | 237.6 | 368.6 | 35 | 879.2 | 50.9 | 7.8 | 2.9 | 100
Campaign | Standard | laser | 6 | 128.9 | 291.7 | 100.3 | 100 | 982.6 | 49.6 | 10.3 | 4.8 | 100
Campaign | Standard | lightsaber | 6 | 120.2 | 260.8 | 39 | 80 | 922.3 | 29.5 | 7.1 | 4.8 | 100
Campaign | Standard | detour | 2 | 111.5 | 295.7 | 305.7 | 0 | 885.4 | 42.7 | 7.3 | 2.9 | 100
Campaign | Nightmare | pistol | 0 | 17.9 | 112 | 52.2 | 0 | 125 | 6.7 | 3 | 0.7 | 100
Survival | Nightmare | pistol | 0 | 26.8 | 112.7 | 69 | 0 | 491.8 | 0 | 2 | 2 | 100
Daily | Nightmare | pistol | 0 | 26.3 | 112.3 | 72.6 | 0 | 340.9 | 0 | 3.7 | 2 | 100
Campaign | Nightmare | prepared | 12 | 170.8 | 159.8 | 308.8 | 676.7 | 1492.9 | 51.2 | 12.5 | 7.6 | 99.3
Campaign | Standard | pistol (weak points) | 12 | 118.3 | 93.3 | 240.1 | 0 | 1172.3 | 34.6 | 14.9 | 7.6 | 100
Campaign | Standard | rifle (weak points) | 12 | 119.6 | 92.4 | 167.9 | 55 | 1156.1 | 36.8 | 20.2 | 7.6 | 100
Campaign | Standard | shotgun (weak points) | 12 | 131 | 118.3 | 205.8 | 45 | 1154.4 | 36.8 | 10.1 | 7.6 | 100
Campaign | Nightmare | prepared (weak points) | 12 | 122.6 | 0.3 | 150.2 | 441.3 | 1476.3 | 26.7 | 21 | 7.6 | 100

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
  adds up to 8 per kill. The armor relay awards 50 once. Extraction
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
2. Does the risk of the armor relay feel worth taking compared with a direct run?
3. Which warning, control or hit felt hard to understand on a phone?

Measure time to first extraction with real players before tuning to the 6–10 minute
goal. Inspect the health and weapon display at small widths. Try denying pointer
lock, switching to a mouse on a touchscreen computer and returning after a tab switch.

The saber retains its base melee damage and cooldown. Its third chained strike adds 2 damage for 0.6 stamina. Its alternating cuts follow
camera-space poses in `frontend/src/game/saberMotion.ts`. Reduced motion shortens
the arc and removes the trail. The new ignite, hum, slash and strike MP3s are
original effects generated with Sound for this game.

## Endless pressure

Survival and Epstein’s Island add two mandatory enemies each wave without a total ceiling. Waves 2–6 each add 1.5% of base infected health and 1% of base incoming damage. From wave 7 each adds 9% and 6%, respectively. Damage rounds up to whole HP. Boss health stays on its own difficulty preset. Pursuit speed rises every wave, with a permanent 18% multiplier from wave four. The director adds one concurrent slot each wave through wave 13, then keeps replacing kills faster. Standard waves 1, 10 and 20 have 6, 24 and 44 mandatory kills, with base spawn intervals of 1.00, 0.50 and 0.38 seconds. Recovery and noise still adjust timing. Earlier Survival benchmark results predate this change.

## Player health

All modes start and cap at 50 HP. Armor remains separate. The gold supply pickup is retired. Earlier benchmark tables predate this change. On Standard seed 42, the precision pistol simulation died on wave five in Survival and Daily. The prepared route reached wave seven in both.

### Guardian patterns

Bloom alternates acid and seven stingers. At half health the fan expands to nine lanes. Every second fan omits the center projectile. Stingers travel at seven tiles per second and can be jumped.

The Siren bar drains from right to left. The Warden section opens with salvo, charge and pulse. At 32 HP Bloom adds stingers, at 16 HP Dredger adds the hook, and at 8 HP Mimic adds the lunge. The last rotation includes all six moves. Difficulty scales starting health, so only the opening section varies in length.
