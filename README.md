# After the Sirens

A single-player zombie FPS for desktop and mobile browsers. In this fictional
campaign, Jeffrey Epstein has taken Graham’s girlfriend Meghan and unleashed a
zombie army. Graham has to clear the city streets, face Epstein, and get Meghan
to Aiden’s getaway van.

- **Ben** has a shotgun for Graham near the entry street.
- **Doug** can patch Graham up after he gets hurt.
- **Louis** scouts the streets and can mark Meghan’s location on the minimap.
- **Sam Elstad** guides Graham by radio and warns him when Epstein enters.
- **Aiden Regan** waits with the van and gets Graham and Meghan out.

Rifle, SMG, and lightsaber pickups are on the streets. The lightsaber is a
short-range melee weapon. Graham can carry two weapons at once. Press **Shift**
to switch between them. If both slots are full, picking up another weapon drops
the equipped weapon on the street so it can be picked back up.

## Play

Use **WASD** to move and the **trackpad or mouse** to look. Press **Space** to
jump, **left-click** to fire, press **E** to interact, and press **Shift** to
switch weapons. Starting a run captures the pointer. Click the game to
recapture it after releasing it. Press **Esc** to release it.
On a phone, including mobile Chrome, drag the Move and Turn pads and use the
Fire, Jump, Switch, and action buttons. Rotate to landscape for a wider view. The
minimap marks nearby objectives and supplies. The sound setting is saved in
your browser.

**Best mobile experience (PWA):** Open the site in Chrome or Safari, then use
“Add to Home Screen” / “Install app”. The app launches in standalone mode with a
preferred landscape orientation so it feels closer to a native game and avoids
browser chrome interfering with the controls.

Clear the 14 zombies to draw Epstein out. Once he’s defeated, follow the
green marker to Meghan, then meet Aiden at the van. If Graham goes down, retry
to start a fresh run.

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
