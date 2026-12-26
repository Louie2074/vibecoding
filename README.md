# After the Sirens

A single-player zombie FPS for desktop and mobile browsers. In this fictional
campaign, Jeffrey Epstein has taken Graham’s girlfriend Meghan and unleashed a
zombie army. Graham has to clear the city streets, destroy the Siren, and get Meghan
to Aiden’s getaway van.

- **Ben** gives Graham 15 armor near the entry street.
- **Doug** can patch Graham up after he gets hurt.
- **Louis** scouts the streets, marks Meghan’s location, and gives Graham a flight suit.
- **Sam Elstad** guides Graham by radio and warns him when the Siren activates.
- **Aiden Regan** waits with the van and gets Graham and Meghan out.

Campaign, Survival and Daily start with the same pistol. The Blood Shop is
the only source of additional weapons. The green $ marks the safehouse.
Enemies and hostile shots cannot enter. You cannot shoot or shove inside.

## Playtesting

Open **Settings & records → Playtest · Jump to floor** from the menu or pause screen. Choose **Boss fight** for direct access to any guardian, a campaign floor, or a wave in Survival, Daily or Epstein’s Island. Pick a primary and optional secondary weapon, expand their upgrade panels, and choose armor, flight and perks. Each retry restores your selection with 1,000 Blood Points and access to all shop tiers. Playtests skip opening scenes and do not save progress, mastery, achievements or scores. Returning to the main menu ends the test.

## Campaign cutscenes

Each chapter opens with a short scene. Two more play when Graham frees Meghan and when they reach Aiden. Eight distinct synthetic voices perform the dialogue. Adjust **Voice acting** in the Sound mixer independently of radio cues. Captions remain available with sound off. Press **Space** or tap **Skip** to get straight to the action. Continue and checkpoint retries skip the chapter opening. Mission select plays it again. Combat and the escape clock stop during scenes.

Under **Settings & records → Display & feedback**, turn off **Story cutscenes** to skip campaign and bonus scenes or use **Reduced motion** for fixed camera shots. Regular Survival and Daily start immediately.

![Graham and Meghan reunited in the Citadel](docs/reunion.jpg)

## Movement and difficulty

Sprint forward and press Jump for a longer leap (half a stamina unit). Press Jump again in the air to dash in your movement direction, or forward if stationary. With the suit, release and tap Fly again while airborne. The dash costs one of four stamina units and recharges in 1.6 seconds. Neither move grants invulnerability.

Standard enemies have 25% more health than Story enemies. Nightmare adds 40% over Story. Boss totals round to whole HP. Aim for heads, shop for upgrades and save stamina for telegraphed attacks.

## Fighting packs

One infected chases while others flank or run ahead to intercept. Reinforcements can enter from unseen streets along your route. Watch the minimap before backing into an alley. Standard and Nightmare add a bonus attacker with the third spawn when the pack has room. That attacker does not count toward the required kills.

Flying clears melee range, but infected can throw at your altitude. When **AIR SHOT** appears, dash sideways, change height or get behind cover. The attacker locks its aim at the start of the 0.7-second windup. The Blood Shop remains protected.

## Field guide

- Press **M** or tap the minimap to track the current mission, a contact, a hidden case or the optional defense. Follow the dashed gold route. The green line always leads to the Blood Shop. Map is rebindable under Settings & records → Keyboard.
- Activate the blue console marked **D** and stay within 1.8 m. The clock pauses outside the zone. Two extra enemies respond. Each defense pays 60 points once. West Gate police gives 25 armor, South Market hospital restores 40 HP, the dock checkpoint gives 18 shock rounds, the Helix radio room pays 100 BP and the Citadel bunker prevents two extraction pursuers.
- After Meghan is free, reach Aiden in 120 seconds or 75 on Nightmare. A retry restores the escape checkpoint. Open the credits after extraction for Sam’s final message.
- Watch low blue Crawlers and violet Stalkers on your flanks. Use Shove or jump to remove a Leech before it bites. Expect a second Warden slam at half health. With the blade equipped, shove incoming projectiles to catch shock ammo. Chain three swings within 0.8s of each other to spend 0.6 stamina for +2 damage.
- Open **Settings & records** for the weapon comparison, 37 achievements, mastery titles, lifetime totals and sound mixer. Touch layout includes left-handed controls, vertical sensitivity, control sizes, opacity and optional horizontal aim assist and auto fire. Both assists are disabled for Daily. Toggle ammo collection, reload, hit numbers, crosshair size and camera kick separately.
- **Epstein’s Island** is a fictional bonus mission on the main menu. Paul Kaiser and Jeffrey Epstein reveal the trap in a skippable scene with two original synthetic voices. Survive endless waves with the Blood Shop and perks. There is no evacuation and your campaign save stays separate.
- Survival offers all five arenas. After every fifth wave you can take 20 points per completed wave and evacuate or keep fighting. From wave 10 the modifier pool includes runner swarms, armored groups and reduced healing. Daily picks the arena and rules from the UTC seed.
- Shop ammo and shock packs refill supplies. Buy a loader and barrel independently. Choose one permanent mod per gun for the run. Compatible guns can fit a suppressor instead of armor piercing. The laser has a heat sink. Shop purchases and storage persist through Continue.

[Infected lineup](docs/new-threats.jpg) · [Tactical map](docs/tactical-map.jpg) · [Armory](docs/armory.jpg) · [Validation and limitations](DEVELOPMENT.md)

## Returning to a campaign

Use **Pause → Save & return to menu** and choose **Continue** in the same browser on the same site. Campaign autosaves every five seconds of play, after shopping, at mission milestones and when the page goes into the background. Continue restores position, threats, health, equipment and objectives. Defeat returns you to the latest checkpoint. Pause also offers Retry checkpoint and Restart mission.

**Mission select** lets you start any of the five missions with a pistol or replay a saved chapter entry with its original loadout and difficulty. Starting another campaign replaces the active save after confirmation. A fresh start in a chapter replaces that chapter’s entry. Winning clears Continue and retains chapter entries. After extraction, Mission select offers New Game+ on Nightmare with 150 BP and a fully unlocked shop.

Use **Mission select → Move a save between devices** to download the active campaign as JSON. Transfer it and choose **Load save file** in the other browser. Confirm to replace Continue and Retry. Chapter archives, settings, XP and badges remain on the original device. Only import your own files.

Saves use browser storage. Clearing site data or closing a private session can remove them. Survival and Daily are single-session and leave the campaign save alone.

## Campaign levels

| Level | Contact | Newly available in the Blood Shop |
| --- | --- | --- |
| 1 · West Gate | Ben gives armor | Revolver, Machine Pistol, SMG, Sawed-Off, Shotgun, Carbine, Rifle |
| 2 · South Market | Doug heals injuries | Flechette, Marksman, Hurricane, Lightsaber |
| 3 · Blackwater Docks | Rescue the dock crew | LMG, Railgun, Laser, Shredder |
| 4 · Project Helix | Louis gives flight | Full catalog |
| 5 · Citadel | Meghan and Aiden | Full catalog |

Clear each map’s horde and complete its objective to challenge the boss.

- West Gate — Restart the street breaker, then sidestep the Warden’s rush and jump its slam.
- South Market — Hold the beacon among the stalls for six seconds. Step out to dodge and resume where you left off. Bloom fires wider acid volleys at half health.
- Blackwater Docks — Find the manifest, move the cargo and open the hatch. Sidestep the Dredger’s hook and jump the anchor.
- Project Helix — Lift lockdown, download the evidence and open containment. Move across the Mimic’s line of attack when its eyes lock on.
- Citadel — Shut down all three towers and destroy the Siren. Reach Meghan, then meet Aiden at the van.

Choose a perk after each of the first four bosses to travel. Your weapons, upgrades
and BP carry over. Uncollected blood is banked before departure. Look for the
green $ on each map for the same protected shop and prices.

The highest Campaign shop tier stays unlocked in this browser. You still buy
weapons with blood points on each run. Survival and Daily use the same unlock
schedule by wave and start at tier one every run. From wave three onward,
Louis remains the contact in endless modes.

## Play

Choose a difficulty for Campaign or Survival. Daily uses Standard and all-guns capacity. Standard introduces the special
enemies across five missions. Story has 26 regular enemies plus reinforcements. Nightmare starts mixing threats
earlier and has less recovery. Survival and Daily have endless waves, with an elite every
fifth wave. Daily shares one UTC seed for the day. Scores and badges stay in this browser.

| Action | Desktop | Touch |
| --- | --- | --- |
| Move and look | WASD and mouse | Left stick and swipe the right side |
| Shoot and aim | Left click and right click or F | Hold and drag Fire to track targets. Pull farther sideways to keep turning. Tap Aim for precision |
| Sprint and jump | Hold Shift and press Space to jump | Push past the top of the stick to sprint. Tap Jump |
| Fly in the suit | Hold Space to rise, release to descend | Hold Fly |
| Reload | R | Load |
| Switch weapons | Q, tap Shift, wheel or 1–9 by slot | Switch |
| Interact | E | Context action |
| Shove or parry | V | Shove / Parry |
| Tactical map | M | Tap minimap |
| Pause | Esc | Pause |
| Retry after defeat | R | Retry |

### Enemy field guide

![Walker, Runner, Brute, Plated, Howler, Volatile and Spitter, left to right](docs/infected.jpg)

The Runner crouches before charging. The Brute raises both fists before a slam. Watch the Howler’s pink fan and the Spitter’s turquoise throat expand as they prepare their attacks.

The dotted gold line follows a walkable route to your objective. The green line leads to the Blood Shop. Open **Pause → Map** for the full map, current assignment, enemy tips and a clue to a hidden case. Each mission has one case containing 40 BP and six shock rounds. Recover all five in a campaign for Treasure hunter.

- Blue armor halves body-shot damage until it breaks at 2 HP. Aim for the head or use melee.
- Pink Howlers summon two reinforcements. Hit them or break sight during the warning.
- Green Volatiles leave acid for four seconds when killed. Back up before finishing them.

Survival changes rules every three waves. Daily uses one rule for the entire UTC day. Blood rush doubles blood drops, Pursuit increases enemy movement speed by 18%, and Reinforced grants armor at the start of affected waves. In Daily, Reinforced grants armor on initial spawn.

### Progress and equipment

First-time defenses, cases and reports give 25 XP each. Personal-best Survival milestones pay 50 XP per five waves. Completing wave five in Daily gives 75 XP once for that UTC challenge.

The first successful supply search on each map reveals a note under Pause → Recovered intel. Settings & records tracks your best single-run kills per weapon. Each personal-best kill counts for 10 XP and each badge adds 100 XP. Live kills add 2 XP, headshots 3, bosses 50 and campaign extractions 150. Every 500 XP raises your rank. In Mission select, ranks 2 through 5 unlock Grit, Stride, Fast hands and Hunter. Choose one starting skill for new campaigns or New Game+. Existing saves and endless modes keep their own perks. Loading a save never credits old attacks. New attacks after a retry count toward lifetime totals.

The shop sells armor plates for 45 BP, a trauma kit for 35 BP, a speed loader for 65 BP and an extended barrel for 55 BP. Attachments apply to the equipped firearm for the run. Choose from a pool of 25 perks between maps.

### Safehouse armory

Look for the green **$** directly south of the park. Stand in the middle
of the safehouse and press **E** or tap **Open Blood Shop**. Combat pauses while shopping.
The two supply boxes remain available up close. From spawn, follow the
green route. The panel below the minimap shows Blood Points, walking distance and a turn arrow. Level two starts facing
its west entrance. Only nearby buildings have letter markers.

Zombies drop red orbs worth 10 BP for walkers, 15 for runners and spitters,
25 for brutes and 50 for bosses. Move within 2.5 m to collect them early.
After five seconds they credit automatically. Blood points are separate from
your score and reset each run.

| Weapon | BP | Best use |
| --- | ---: | --- |
| Revolver | 25 | Heavy sidearm |
| Machine pistol | 30 | Close automatic fire |
| SMG | 35 | Mobile crowd control |
| Sawed-off | 40 | Two wide blasts |
| Shotgun | 45 | Seven pellets, reload one shell at a time |
| Carbine | 50 | Fast mid-range shots |
| Rifle | 55 | Long street fights |
| Flechette | 60 | Tight volley of five darts |
| Marksman | 65 | Precision shots up to 19 m |
| Hurricane | 70 | Rapid fire with a 50-round drum |
| Lightsaber | 80 | Melee with unlimited swings |
| LMG | 85 | Sustained fire with a 90-round belt |
| Railgun | 95 | Punch through enemies in a line |
| Laser | 100 | Fire in bursts to manage heat |
| Shredder | 110 | Automatic six-pellet blasts |

Upgrade the equipped weapon for 30, 55 and 80 BP. Each tier adds 35% of
base gun damage, 50% for the blade or 15% for the laser. The laser
deals 0.4 damage every 0.05 seconds, overheats after two seconds of sustained
fire and vents for two seconds. It leaves shock ammo for other guns.
Upgrades and purchases last for the run.

### Exploring the city

Follow the colored minimap initials to marked buildings. Enter from the west
or north and use Interact near a lit supply box. Police has shock rounds and Checkpoint has ammo. Hospital and Safehouse have medical supplies. Look for shock rounds
at Fuel Stop, Radio and Bunker. Market has sprint boosts and ammo. Sealed
caches alert two extra enemies. The two Metro stations offer repeat rides.
Outside the safehouse, zombies can follow you indoors, so keep a path to the second exit.

The arrow near the crosshair points toward an incoming attack. Move clear or
face the attacker and shove within 2.1 m. When the arrow turns green, a
timed parry stuns the zombie for 1.7 seconds and shortens your cooldown.
Headshots, saber hits and shock rounds can interrupt windups. Dodge boss attacks.

Choose **All guns** to carry every purchase or **2 slots** to store replaced
weapons at the shop. Retrieve them for free with ammo and upgrades intact.
If both guns run dry the starter pistol returns automatically. Each loadout
has its own records.
The Shift tap shortcut applies with the default hold-to-sprint binding.
Use Q or the wheel when sprint is toggled.

Starting and resuming request mouse capture. Esc, focus loss and losing capture
pause a run. In a restricted browser, move the cursor over the game for free aim.
Auto follows actual mouse or touchscreen input. Select Mouse or Touch under
Settings & records to override it. Select a binding, then press a letter, arrow,
Shift or Space to reassign it. Conflicting bindings swap. Pause to adjust the
mix, motion, field of view or quality. Settings and records are saved locally.

**Best mobile experience (PWA):** Open the site in Chrome or Safari, then use
“Add to Home Screen” / “Install app”. The app launches in standalone mode with a
preferred landscape orientation so it feels closer to a native game and avoids
browser chrome interfering with the controls.

Red dots on the minimap track every zombie. A gold outline marks the boss.
The Siren has four phases. Strafe its three-shot salvo, sidestep its locked
charge and jump during the pulse warning. At 8 HP the crown spins and the pulse fires two pairs of shots. Jump in the gap between them. Each attack leaves its core
vulnerable to extra damage during recovery.
Follow the green marker to Meghan and then to the van. Maximum health is 50 HP.
R marks the relay. Defend it for six seconds
to get 50 points and armor. Each side activity attracts two extra enemies.
Both are optional. See [Balance notes](BALANCE.md) for tuning and playtest commands.

## Local development

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite, normally [localhost:5173](http://localhost:5173).
The campaign runs locally in the browser.

From the repository root:

```sh
npm test
npm run typecheck
npm run build
```

`npm run build` writes the static site to `frontend/dist`.

## First-person weapon effects

The ten specialty weapons use PlayCanvas geometry built on first equip in
`frontend/src/game/customArms.ts`. Their recoil and reload poses live in
`frontend/src/game/armory.ts`. Animation progress comes from the kit's
reload timer so Fast Hands, weapon changes and pauses stay synchronized.

`frontend/src/scenes/armSounds.ts` synthesizes a shot and three mechanical
sounds for each of these weapons. Web Audio caches the buffers on first use.
The original pistol, SMG, rifle and shotgun still use recorded gun sounds.

## Project layout

- `frontend/src/Campaign.ts` runs the mission simulation.
- `frontend/src/main.ts` starts PlayCanvas, input, HUD, and the held weapon.
- `frontend/src/game/` builds the city, characters, minimap, and viewmodel.
- `frontend/src/scenes/` draws the combat HUD and plays weapon audio.
- `frontend/public/` holds models, textures, and gun audio.
- `shared/` contains the city map, movement, mission constants, and weapon stats.
- `assets/references/` contains the user-supplied source images.

Agent build notes are in [AGENTS.md](AGENTS.md). After finishing a change,
agents commit on `main` and push straight to `origin/main`. Vercel serves the
static build from `frontend/dist`.

Both island characters share the screen. Their expressions follow the audio clock or scene timing when muted. Reduced Motion keeps facial reactions and lip-sync while holding their bodies still. The scene is fictional.

On the island, clearing every fifth wave triggers a skippable two-voice taunt before upgrades. The first exchange plays once per run, followed by five rotating exchanges. Defeat plays a three-second shared laugh before the score screen. Both respect Story cutscenes and the voice mixer.
