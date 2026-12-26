# After the Sirens 2.0 development log

Baseline 3ecbf44. PlayCanvas renders shared collision grids. Campaign owns fixed-step combat and Kit owns inventory. The static Vite build, typecheck and 72 tests passed. Standard seed 42 took 64 seconds with the pistol. Survival and Daily reached wave seven. The game had three maps, persistent settings and shop tiers, no saved run, and a single campaign launch button.

## Areas changed
- Save and restore run state, mission selection, retry checkpoints and storage failure handling
- Expand maps, narrative, guardians, encounters and navigation
- Progression, equipment, controls, audio and performance
- Regression tests, balance measurements and browser checks

## Verification

The build and typecheck passed with 78 passing tests. The rifle route now compares a full run with one restored every two simulation seconds and before every perk choice. Both extracted with the same score, health, damage, weapon history and time. See BALANCE.md for seed 42. Headless Chromium at 960×540, 740×360 and 375×667 resumed with a rifle, 83 BP and 63 HP after a reload and selected the Citadel. These browser checks used instrumentation and touch emulation. Physical phone performance and human difficulty still need playtesting. The production bundle still triggers Vite's size warning.

Campaign snapshots are local to one browser origin. Future incompatible changes should migrate or increment the snapshot schema. Profile version 2 remains backward compatible with optional settings and weapon records.

## Field update verification

The suite now includes 86 tests. The new checks cover walkable routes, hidden cases, enemy counters, crossfire, modifiers, malformed saves, older snapshots and Nightmare extraction. Instrumented Chromium exercised campaign download and import after clearing storage at 960×540, 740×360 and 375×667 and confirmed boss music playback in phase four. Touch emulation exercised simultaneous movement and fire, swipe look, aim, sprint, cancellation and shop entry. See BALANCE.md for the 120 simulated runs.

## Field operations pass · 4365bf3

Fetched main clean. Baseline build and typecheck passed, 92 tests passed. Seed 42 Standard pistol, shotgun and rifle extracted in 138, 153 and 131 seconds. Five campaign maps, bespoke guardians, gunfire, checkpoint transfer, shop tiers, field map and mobile drag fire already exist. The older mission summary in AGENTS describes obsolete ground drops. Keep the current exclusive shop economy.

Audit findings and work queue
- Profile counts weapon bests only. Add event-based career history, achievement criteria and rewards without re-crediting restored inventory.
- Endless renderer and simulation hardcode West Gate. Share arena selection and protect UTC fairness.
- Expand shop comparisons, combat feedback, director behavior and briefing. Separate touch and sound preferences.
- Check serialization, routes, browser layouts and production build. Keep legacy service untouched.

### Implementation and architecture

Campaign remains authoritative for encounter timing, optional jobs, enemy tactics, projectile counters, mods, loot and extraction. The map index is separate from the equipment tier so Survival and Daily can use a fixed district between waves. Defense definitions are shared by the scene, map, interaction and checkpoint logic. Patrol spawns are extras and do not advance the mandatory quota. New saves keep version 1 with explicit defaults for pre-update snapshots. Profile version 2 stores cumulative shot data separately from snapshots. Discovery flags and challenge records prevent repeat XP for loading the same progress. Local saves are editable and are unsuitable for competitive verification.

The PlayCanvas renderer retains one scene per visited map. New infected share cached mesh parts, armor visibility and death states belong to individual instances. The original guardian scene remains visible for a 0.76 second collapse before perk selection. Reduced motion skips that delay and rain. Rain shares the depth-tested effect mesh with gunfire and uses no gameplay randomness. Radar refresh is capped at 20 Hz on Low or 30 Hz otherwise. The simulation still steps at 60 Hz. Armory comparisons use shared weapon data. The sound mixer controls existing tracks, effect playback and native Web Audio synthesis. No paid dependency or backend was added.

### Verification

- Production build, typecheck, 111 tests and whitespace checks passed. Build retains the Vite bundle size warning. Checked production HTML, manifest, model, texture and audio paths. The old manifest referenced a source-only portrait. Added square beacon icons and verified pointer lock and refresh on a clean run without console errors.
- BALANCE.md records the 192-trial matrix and weapon table. Also ran ten seed 42 routes. A bot death is an observed gameplay outcome. A perfect-aim bot does not estimate human clear rates.
- Chromium matrix on the production build during development covered 1920×1080, 1366×768, 1280×720, 960×540, 844×390, 740×360, 568×320, 390×844, 375×667 and 320×568. Inspected representative screenshots. Automated inputs exercised launch, settings, movement and firing, denied pointer lock, aim, sprint, cancellation, shop purchase, both endless modes, navigation, pause, return and Continue. The narrower six used browser touch emulation. No physical phone or Safari test.
- Selected desktop and mobile runs covered transfer, phase four music, rescue, death, retry at extraction and victory, rain and Survival cash-out. Rechecked the armory, defense, Warden transition, import, finale and extraction on the updated build. The harness controlled frame stepping and seeded encounters through local browser instrumentation. No instrumentation shipped. Separate Chromium smoke used normal rendering, pointer lock, pause on release, recapture and page reload. The full matrix was not rerun after every change.

### Remaining work by phase

- 0–3. Kept the five shipped layouts, contacts and major objectives. The briefing is optional text. Full cinematic intro, queued dialogue, a physical escort, additional mandatory steps, hidden rooms, vertical routes, destructible terrain and a comprehensive rework of landmarks remain open.
- 4–6. Added encounter and noise logic, three breeds, armor breaks, blade counters and hit feedback. A full perception state machine, independent patrols, player prediction, bespoke samples per infected and comprehensive locomotion tuning remain open.
- 7–11. Touch controls have preset layouts. Free placement, floating stick, interaction assistance, visual attachment meshes, a complete skill tree and perk rarity/icon system remain open. The shop keeps one special mod slot and two independent upgrades. Profile counts new play from this update onward.
- 12–15. No new bosses. Existing attack sets remain apart from Warden changes and collapse effects. Breakable Siren modules, Bloom pods, Mimic decoys, advanced Dredger throws and fully distinct scores for each scene remain open. Radio is text with sound cues. Touch users can read the latest line in Pause. The comparison panel is statistical.
- 16–20. Saves are local. Survival and Daily do not resume between sessions. No separate Daily leaderboard. No long-duration memory study, device frame-rate measurements, dynamic resolution, free HUD editor or general text scaling. Additional authored secrets and advanced accessibility controls remain open.
- 21–24. No exhaustive input, hardware, malformed-state or loadout matrix. Next prioritize physical mobile testing, human difficulty data, map traversal and deeper guardian mechanics. Production deployment must be confirmed separately from the Git push.
