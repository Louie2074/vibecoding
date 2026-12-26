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

Fetched main clean. Baseline build and typecheck passed, 92 tests passed. Seed 42 Standard pistol, shotgun and rifle extracted in 138, 153 and 131 seconds. Five campaigns maps, bespoke guardians, gunfire, checkpoint transfer, shop tiers, field map and mobile drag fire already exist. The older mission summary in AGENTS describes obsolete ground drops. Keep the current exclusive shop economy.

Audit findings and work queue
- Profile counts weapon bests only. Add event-based career history, achievement criteria and rewards without re-crediting restored inventory.
- Endless renderer and simulation hardcode West Gate. Share arena selection and protect UTC fairness.
- Expand shop comparisons, combat feedback, director behavior and briefing. Separate touch and sound preferences.
- Check serialization, routes, browser layouts and production build. Keep legacy service untouched.
