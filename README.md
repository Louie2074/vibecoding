# After the Sirens

A single-player zombie FPS for desktop and mobile browsers. In this fictional
campaign, Jeffrey Epstein has taken Graham’s girlfriend Meghan and unleashed a
zombie army. Graham has to clear the city streets, face Epstein, and get Meghan
to Aiden’s getaway van.

- **Ben** has a shotgun for Graham near the entry street.
- **Doug** can patch Graham up after he gets hurt.
- **Louis** scouts the streets, marks Meghan’s location, and gives Graham an Iron Man suit.
- **Sam Elstad** guides Graham by radio and warns him when Epstein enters.
- **Aiden Regan** waits with the van and gets Graham and Meghan out.

Rifle, SMG, and lightsaber pickups are on the streets. The lightsaber is a
short-range melee weapon. After Louis hands over the suit, hold Jump or the
Fly button to rise, release it to descend, and hold Fire for a continuous palm
beam. Flying keeps Graham out of reach of zombies on the ground.

## Play

Choose Campaign, Survival or Daily and a difficulty. Standard introduces the special
enemies over three waves. Story has 14 walkers. Nightmare starts mixing threats
earlier and has less recovery. Survival and Daily are endless, with an elite every
fifth wave. Daily shares one UTC seed for the day. Scores and badges stay in this browser.

| Action | Desktop | Touch |
| --- | --- | --- |
| Move and look | WASD and mouse | Move and Turn pads |
| Shoot and aim | Left click and right click or F | Fire and Aim |
| Sprint and jump | Hold Shift and press Space to jump | Run and Jump |
| Fly in the suit | Hold Space to rise, release to descend | Hold Fly |
| Reload | R | Load |
| Switch weapons | Q, tap Shift, wheel or 1–5 by slot | Switch |
| Interact | E | Context action |
| Shove or parry | V | Shove / Parry |
| Pause | Esc | Shove or parry | V | Shove / Parry |
| Pause |
| Retry after defeat | R | Retry |

### Safehouse armory

Look for the green **$** directly south of the park. Stand in the middle
of the safehouse and press **E** or tap **Shop**. Combat pauses while shopping.
The two supply boxes remain available up close.

Zombies drop red orbs worth 10 BP for walkers, 15 for runners and spitters,
25 for brutes and 50 for bosses. Move within 2.5 m to collect them early.
After five seconds they credit automatically. Blood points are separate from
your score and reset each run.

Buy an SMG for 35 BP, shotgun for 45, rifle for 55 or lightsaber for 80.
Upgrade the equipped weapon for 30, 55 and 80 BP. Each tier adds 50% of
its original damage. In two-slot mode, walk up to a dropped weapon to
recover it. Its upgrades last for the run.

### Exploring the city

Follow the colored minimap initials to marked buildings. Enter from the west
or north and use Interact near a lit supply box. Police and Checkpoint carry
guns. Hospital and Safehouse have medical supplies. Look for shock rounds
at Fuel Stop, Radio and Bunker. Market has sprint boosts and ammo. Sealed
caches alert two extra enemies. The two Metro stations offer repeat rides.
Zombies can follow you inside, so keep a path to the second exit.

The arrow near the crosshair points toward an incoming attack. Move clear or
face the attacker and shove within 2.1 m. When the arrow turns green, a
timed parry stuns the zombie for 1.7 seconds and shortens your cooldown.
Headshots, saber hits and shock rounds can interrupt windups. Dodge boss attacks.

Choose **All guns** to retain every weapon or **2 slots** to trade the
equipped weapon for a third pickup. The discarded gun stays where it fell
with its remaining ammunition. Records are separate for each loadout.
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

Clear the waves to draw out the boss. Dodge shots and sidestep charges.
Follow the green marker to Meghan and then to the van. On the minimap, a gold
plus marks a noisy supply locker. R marks the relay. Defend it for six seconds
to get radar and armor. Each side activity attracts two extra enemies.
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
