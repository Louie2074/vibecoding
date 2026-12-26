# After the Sirens 2.0

- Added Continue, checkpoint retries, five mission starts, chapter replays and local campaign saves. Existing controls, records and shop tiers stay in the same profile.
- Added Blackwater Docks and Project Helix with rescue and containment objectives. The Citadel now has three shield towers. The Dredger and Mimic have distinct bodies, attack cues, counters and sound effects.
- Added recovered intel, New Game+, personal weapon bests, badges and ranks. Expanded the perk pool to 25 and added armor, healing and two firearm modifications to the Blood Shop.
- Added aim speed, high contrast, optional touch sprint and optional continuous turning. Improved small landscape menus.
- Load each map when first visited. Adjust music levels for shelter and horde pressure. Allow extra time between spawns at low health in a crowd.

## Field update

- Added Plated, Howler and Volatile enemies, rotating Survival rules and a fixed UTC Daily modifier.
- Added a fourth Siren phase and crossfading boss music. Sound generated the original instrumental track in frontend/public/audio/overdrive.mp3.
- Added pause maps, walkable objective guidance, hidden cases, a Treasure hunter badge and four unlockable starting skills.
- Added campaign file transfer and validation. Previous local saves remain compatible.

## Infected redesign

- Replaced the three shared horde models with seven articulated designs and three Walker outfits. Guardian models and enemy stats are unchanged.
- Zombies turn into their attacks, plant their feet, recoil when staggered and collapse on death. Attack poses use the simulation clock, including after Continue.
- Body parts share cached geometry. The game no longer downloads the three old zombie GLBs at startup.

## Gunfire and hit effects

- All 14 firearms now show [muzzle flashes and tracers](docs/gunfire.jpg) that follow the barrel through recoil. Shotguns show each pellet's path.
- Added smoke, ejected casings, impact sparks and animated blood droplets that leave fading stains. Turn off Blood effects in Settings & records or enable Reduced motion to tone down the action.
