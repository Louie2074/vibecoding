# After the Sirens 2.0

- Added Epstein’s Island, a standalone endless arena with a voiced fictional intro, 16 spawn gates and no evacuation.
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

## Field operations

### Missions and encounters

- Expanded the optional briefing, radio reports, critical-health warning, case discoveries and guardian handoffs. Meghan cuts the alarm and releases evidence at extraction. A final transmission is available under the victory credits.
- Each district gains a defense terminal with an optional hold timer, two reinforcements, a once-only reward and a map route. The bunker job clears the final escape patrol. Aiden waits 120 seconds after the rescue, or 75 on Nightmare.
- Added articulated Crawlers, Stalkers and Leeches with distinct silhouettes, attack cues and responses. Stalkers check collision before flanking. Shove and jump both release a Leech. Body fire can knock the vest off a Plated enemy.
- Adjusted reinforcement cadence for recovery, weapon noise and ammunition. The Warden accelerates at low health and chains slams. Guardians collapse with debris. Blackwater has rain on Medium and High with motion enabled.

### Weapons and progression

- The Blood Shop separates inventory, stored gear, supplies and attachments. It compares weapon stats, shows shortfalls and equips carried weapons for free. Added bullet and shock refills, armor piercing, suppressors and laser cooling with one special mod slot per weapon.
- Added a three-hit blade combo and a timed shove that captures incoming rounds. Added optional damage numbers, streak feedback and a last-hit recap.
- Added the side-by-side armory, 37 achievement criteria, active perk list, lifetime weapon totals, mastery titles, discovery XP and full-run timing. Legacy bests remain. Historical damage and accuracy are not inferred.
- All five locations are Survival arenas. Every fifth wave offers an exit bonus. Added three later modifiers. Daily uses a shared arena and locks difficulty and inventory rules.

### Controls, audio and maintenance

- M or a minimap tap opens the tactical map. Players can track missions, cases, allies and defense jobs. Marker shapes distinguish acid, armor, bosses and ranged threats.
- Added touch mirroring, control sizes, opacity, vertical scaling, assisted aim, optional auto fire, ammo pickup and reload options. Added camera kick, crosshair scale, hints replay and fullscreen where supported.
- Split sound controls, varied footsteps by district, added stereo direction to selected boss warnings and adapted the existing music mix for hordes and extraction.
- Reduced minimap refresh work, reused the particle mesh for weather and replaced missing production install icons. Added checkpoint defaults, inventory checks, migration tests and a 192-run balance harness.

## Campaign cutscenes

- Added seven skippable sequences with 21 in-engine shots, character performances, timed dialogue and sound cues. Each chapter now leads into the next clue in Meghan’s trail.
- Added the synchronized first pulse, a reunion before the escape clock starts counting down and a moving van for the finale. Fixed the parked van overlapping Aiden and Meghan.
- Added rooftop transmitters, a Helix archive and crane hooks as story landmarks.
- Added a saved cutscene toggle and fixed-camera playback with reduced motion. Continue and Retry bypass introductions. The game records victory before the final sequence.

## Voice cast

- Added 65 original spoken clips generated with Sound for eight roles. Campaign scenes, chapter reports, dispatch calls, discoveries and the post-credits transmission use the same cast.
- Recast Doug with a heavier street delivery and AAVE lines across his clinic, beacon, antitoxin, heal, and dock reports.
- Added independent voice volume, radio filtering, music ducking and a bounded cache. Wave calls use reusable wording with the number on screen.

## Difficulty and movement

- Reduced base damage by 20% for all 14 ranged Blood Shop weapons. Gun upgrades now add 35% per tier and beam upgrades add 15%. The pistol keeps its starting damage and the blade retains its melee stats.
- Raised new enemy and guardian health on Standard and Nightmare. Existing saves keep the current HP of already spawned enemies.
- Added sprint leaps and directional air dashes with stamina costs, collision checks, touch hints and checkpoint support.

## Pack tactics

- Added pursuit, interception and flanking roles, faster chases and hidden spawn positions on reachable streets. Faster waves retain their original kill objectives.
- Increased the Standard and Nightmare caps to 10 and 12. Added one optional attacker on the third spawn when there is capacity.
- Increased base swipe damage from 5 to 7, stalker hits from 8 to 11, rushes from 9 to 12 and slams from 22 to 27.
- Added aimed air shots, flight warnings and altitude-aware projectile rendering. Ground acid no longer damages high-flying players.
