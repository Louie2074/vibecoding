# Balance and verification

Run `node --import tsx frontend/test/routes.mjs` from the repository root.
The harness uses normal movement, line of sight, pickups and firing. It
automatically aims at visible targets every five ticks, chooses armor when
available, and mostly stands still in fights. It does not model human accuracy,
discovery, distraction, kiting or the time spent choosing an upgrade.

## Field operations results

Baseline on 4365bf3 with Standard seed 42 took 138s for pistol, 153s for shotgun and 131s for rifle. With the current build those routes extracted in 141s, 147s and 132s. The detour took 137s. SMG took 135s, laser 116s and the blade route died after 67s. Survival and Daily reached wave 7 at 100s with 1,248 points each.

Run `node --import tsx frontend/test/balance.mjs` for the 192 trials below. Means include losses. Campaign success means extraction. Survival and Daily success means reaching wave seven. Daily uses synthetic seeds 1–12 and difficulty overrides for stress testing. The menu fixes Daily to Standard. Shop routes start with the pistol, buy when eligible and fall back to it if necessary. Prepared uses rifle upgrades, medical supplies, armor, timed jumps and counters with checkpoint restores.

Mode | Difficulty | Route | Success / 12 | Time | Damage | Rounds | BP spent | BP credited | Boss time | Groups | Longest empty | Accuracy
---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:
Campaign | Story | pistol | 12 | 121.1 | 84.6 | 209.7 | 0 | 705.8 | 46.2 | 18.3 | 7.6 | 100
Survival | Story | pistol | 11 | 100.1 | 159.5 | 239.8 | 0 | 1375.5 | 14.7 | 12.6 | 2 | 100
Daily | Story | pistol | 11 | 95.1 | 154.3 | 232.3 | 0 | 1308.8 | 13.4 | 17.3 | 2 | 100
Campaign | Standard | pistol | 11 | 135.1 | 214 | 292.8 | 0 | 1086.8 | 48.3 | 19.6 | 7.1 | 100
Survival | Standard | pistol | 10 | 99.8 | 169.8 | 239.2 | 0 | 1375.7 | 14.6 | 12.6 | 2 | 100
Daily | Standard | pistol | 10 | 94.6 | 168.8 | 231.9 | 0 | 1303.4 | 13.4 | 17.3 | 2 | 100
Campaign | Standard | shotgun | 9 | 134.9 | 232.3 | 239.3 | 45 | 1029.3 | 45.5 | 14.7 | 6.2 | 100
Campaign | Standard | rifle | 12 | 131.1 | 166.5 | 185.5 | 55 | 1121.7 | 47.6 | 24.5 | 7.6 | 100
Campaign | Standard | smg | 12 | 127.2 | 100.4 | 301 | 35 | 1127.7 | 40 | 25.1 | 7.6 | 100
Campaign | Standard | laser | 12 | 118.5 | 83.1 | 70 | 100 | 1103.9 | 41.4 | 25.5 | 7.6 | 100
Campaign | Standard | lightsaber | 10 | 149.8 | 260.6 | 26 | 80 | 1130.5 | 35.6 | 11.1 | 6.7 | 100
Campaign | Standard | detour | 12 | 145.1 | 192.5 | 306.8 | 0 | 1135.8 | 52 | 20.6 | 7.6 | 100
Campaign | Nightmare | pistol | 0 | 62.7 | 124.8 | 163.4 | 0 | 638.4 | 21 | 12.7 | 2 | 100
Survival | Nightmare | pistol | 0 | 69.9 | 134.2 | 168.7 | 0 | 1274.8 | 0.4 | 9.8 | 2 | 100
Daily | Nightmare | pistol | 0 | 65.3 | 131.3 | 160.4 | 0 | 942.3 | 1.1 | 11.5 | 2 | 100
Campaign | Nightmare | prepared | 12 | 121 | 0 | 148.4 | 426.3 | 1384.9 | 25.9 | 28.4 | 7.6 | 100

Times are simulation seconds. Damage is health lost after armor. Rounds exclude beam ticks and melee. BP credited includes direct grants and excludes uncollected drops. Boss time sums all guardian phases. Groups count transitions from zero to one or more living enemies. Longest empty measures the longest continuous interval without enemies including transit before extraction. Accuracy is the percentage of attacks hitting any target. The bot uses exact aim, so these numbers substantially overstate human accuracy.

The initial blade run cleared 9/12 Standard seeds. After the combo and parry pass it cleared 10/12. The bot does not deliberately parry. The shotgun remains sensitive to distance, pellet spread and the bot's tendency to stand still. Zero health damage on prepared Nightmare reflects automated dodging and purchased armor. Human testing is needed before adjusting Nightmare or the beam further.

## Base weapon reference

Weapon | BP | Hit | Attacks/s | Burst DPS | Sustained DPS | Mag + reserve | Reload s | Range m | Spread rad | Role
---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---
laser | 100 | 0.5 | 20.00 | 10.00 | 5.00 | ∞ | 0 | 14 | 0.045 | Beam · overheats in 2s
pistol | 0 | 1 | 4.00 | 4.00 | 2.86 | 12 + ∞ | 1.2 | 9 | 0.11 | Starter · unlimited reserve
smg | 35 | 1 | 10.00 | 10.00 | 6.38 | 30 + 90 | 1.7 | 8 | 0.15 | Rapid fire
shotgun | 45 | 0.82 × 7 | 1.33 | 7.65 | 4.42 | 6 + 18 | 0.55 | 5 | 0.255 | Seven pellets · shell reload
rifle | 55 | 2 | 2.22 | 4.44 | 3.51 | 15 + 45 | 1.8 | 12 | 0.07 | Long range
lightsaber | 80 | 3 | 2.63 | 7.89 | 7.89 | ∞ | 0 | 2.4 | 0.55 | Melee · unlimited
revolver | 25 | 2 | 2.38 | 4.76 | 3.02 | 6 + 42 | 1.45 | 10 | 0.09 | Heavy six-shooter
machinepistol | 30 | 0.8 | 12.50 | 10.00 | 6.15 | 20 + 100 | 1 | 6 | 0.16 | Close-range automatic
sawedoff | 40 | 1.15 × 9 | 2.94 | 30.44 | 10.45 | 2 + 26 | 1.3 | 4 | 0.35 | Wide fan · twin barrels
carbine | 50 | 1.4 | 5.56 | 7.78 | 5.82 | 24 + 96 | 1.45 | 11 | 0.095 | Fast mid-range fire
flechette | 60 | 1 × 5 | 2.08 | 10.42 | 7.35 | 8 + 32 | 1.6 | 8 | 0.12 | Tight five-dart volley
marksman | 65 | 4 | 1.43 | 5.71 | 4.41 | 8 + 32 | 1.65 | 19 | 0.04 | Precision · 19 m reach
hurricane | 70 | 0.9 | 15.38 | 13.85 | 8.74 | 50 + 150 | 1.9 | 8 | 0.13 | Ultra-fast · 50 round drum
lmg | 85 | 1.6 | 8.33 | 13.33 | 10.29 | 90 + 180 | 3.2 | 12 | 0.125 | Sustained fire · 90 rounds
railgun | 95 | 6 | 0.87 | 5.22 | 3.56 | 4 + 20 | 2.15 | 24 | 0.035 | Pierces a line of enemies
shredder | 110 | 0.85 × 6 | 3.85 | 19.62 | 12.34 | 16 + 64 | 2.45 | 6 | 0.21 | Automatic · six pellets

DPS assumes every pellet hits a single target. Sustained is a conservative estimate using magazine firing time plus full reload, including six shell loads for shotgun. The laser estimate assumes a full overheat and lockout. The blade excludes its combo. Spread is the angular targeting tolerance for single rounds or half the pellet fan. Body width adds tolerance. Unmodified firearms share a camera kick of 0.018 radians per shot or 0.008 while aiming, capped at 0.05. The beam and blade have no kick. Movement multipliers are shared across weapons. Three shop damage tiers each add 50% base damage or 20% for the laser. Loaders cut reload time by 20%, extended barrels add 25% reach. Piercing rounds bypass body armor. Suppressors reduce hearing radius to 2 m. The heat sink shortens lockout to 1.5s and increases passive cooling by 50%.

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
