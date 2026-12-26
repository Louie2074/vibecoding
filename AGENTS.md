# Agent instructions

## Game

After the Sirens is a single-player browser FPS built with PlayCanvas,
TypeScript, and Vite. The PlayCanvas client renders a 3D city and characters.

The story is a fictional zombie campaign. Graham is the playable character.
Jeffrey Epstein has taken Graham’s girlfriend Meghan and unleashed a zombie
army. Graham clears the horde, defeats Epstein, reaches Meghan, and meets
Aiden at the van to get her out. Keep the city fictional.

| Character | Role |
| --- | --- |
| Graham | Playable protagonist |
| Meghan | Graham’s girlfriend, who helps get herself and Graham to extraction |
| Ben | Ally who gives Graham a shotgun |
| Doug | Ally who treats Graham’s injuries |
| Louis | Scout who marks Meghan’s location and gives Graham an Iron Man suit |
| Sam Elstad | Radio contact who guides Graham through the mission |
| Aiden Regan | NPC who waits with the getaway van and gets Graham and Meghan out |
| Jeffrey Epstein | Antagonist and boss who unleashes the zombie army |

Run the campaign entirely in the browser. Keep simulation and mission rules
in the campaign module, separate from PlayCanvas rendering and desktop or touch
input. Use the shared city geometry for movement, wall collision, line of sight,
and rendering. Keep story beats and interaction prompts consistent on desktop
and mobile. The campaign must stay playable in mobile Chrome: start from the
briefing, move and turn with the on-screen pads, fire, jump, fly after Louis
gives the suit, switch weapons, interact, and retry, with health and weapon
status still readable beside the touch controls. Graham carries two weapons. Shift or the Switch button swaps
them. A third pickup drops the equipped weapon onto the street.

## How to build and run

Use Node.js 22 or newer. Install from the repository root:

```sh
npm ci
npm run dev
```

Vite serves the frontend at [http://localhost:5173](http://localhost:5173).
The campaign is a static browser app. It does not need the legacy Fly service.

Before finishing code changes, run these from the repository root:

```sh
npm run build
npm run typecheck
npm test
```

`npm test` is required for gameplay and input changes. `npm run build` typechecks
the frontend with `tsc -b` and writes the static site to `frontend/dist`.
`npm run typecheck` runs `tsc --noEmit` in the frontend workspace. Tests live in
`frontend/test/*.test.mjs` and run with Node’s test runner plus `tsx`.

Keep the root lockfile in sync with workspace manifests. Keep credentials,
local environment files, dependencies, and build outputs out of commits.

## Git

Work on `main`. After finishing a change, commit it on `main` and push straight
to `origin/main`. Keep every change on that branch. Do not wait for a separate
push request.

## Architecture

Campaign simulation is independent of PlayCanvas. Rendering, HUD, audio, and
input read campaign state and send player actions back into it.

| Path | Role |
| --- | --- |
| `frontend/src/Campaign.ts` | Mission loop: movement, zombies, boss shots, pickups, ally talk, rescue, extract |
| `frontend/src/main.ts` | PlayCanvas app, camera, input, HUD sync, viewmodel, actor placement |
| `frontend/src/game/` | City, characters, textures, minimap, first-person viewmodel, asset loading |
| `frontend/src/scenes/` | Combat HUD, weapon audio, pose smoothing |
| `frontend/src/touchControls.ts` | Mobile Move/Turn pads and Fire, Jump, interact, retry |
| `frontend/index.html` and `frontend/src/style.css` | Briefing, HUD, touch layout |
| `shared/cityMap.ts` | 64×52 city grid, buildings, streets, gates, collision, line of sight |
| `shared/movement.ts` | 60 Hz movement, jump, flight, eye height |
| `shared/weapons.ts` | Pistol, SMG, shotgun, rifle, lightsaber, laser stats |
| `shared/enemies.ts` | Zombie points and Epstein boss stats |
| `shared/campaign.ts` | Horde size and Meghan’s location |
| `frontend/public/` | Models, textures, and gun audio served as static files |

Campaign map coordinates use `x` east and `y` south. PlayCanvas places those
as world `x` and `z`, with `y` up. `main.ts` converts with
`setPosition(player.x, eye, player.y)`.

Mission flow:

1. Graham starts on the entry street with a pistol.
2. Ben gives the shotgun. Doug heals. Louis marks Meghan and gives the Iron Man
   suit: hold Jump or Fly to rise, release to descend, and hold Fire for a
   continuous palm beam. Flying puts Graham out of reach of zombies on the ground.
3. Rifle, SMG, and lightsaber pickups sit on open streets. Graham holds two
   weapons, switches with Shift, and drops the equipped weapon when a third
   pickup fills the loadout.
4. Clearing 14 zombies starts the Epstein fight. Epstein has 48 HP and fires
   projectiles that stop on walls.
5. After Epstein falls, rescue Meghan, then meet Aiden at the van.

## First-person viewmodel

`frontend/src/game/viewmodel.ts` parents the held weapon and hands to the camera.
The camera uses FOV 68 and `nearClip` 0.08 so the gun stays in front of the near
plane.

Keep these rules when changing the held weapon:

- Point each barrel toward the crosshair. Quaternius pistol, shotgun, and SMG
  models run along local X, so their holders use yaw near 90. The rifle runs
  along local Z, so its holder uses yaw 0. The lightsaber is built in code and
  held blade-up. The Iron Man gauntlets are built in code with the palms facing
  the crosshair.
- Keep hands as camera-space siblings of the gun holders. Do not parent hands
  to a yawed or scaled gun. Parenting them that way twists the arm and can
  turn a capsule into a vertical pole.
- Pose each weapon in `WEAPON_POSE` and place the matching hands at `GRIP`.
  After a pose change, start the campaign and confirm the barrel faces forward
  and the arms come up from the bottom of the screen on desktop and mobile.
- Leave `frontend/public/models/weapons/arms.glb` unused. That WRAD mesh is a
  rest/T-pose with no animations, so loading it shows empty hands at the screen
  edges.

Gun meshes load from `/models/weapons/{pistol,shotgun,rifle,smg}.glb`.
Character meshes load from `/models/characters/{id}.glb`. City props load from
`/models/kenney/`. Surface maps load from `/textures/{name}/{color,normal,roughness}.jpg`.
Shot audio loads from `/audio/guns/{weapon}.mp3`. Credits for those assets are
in `frontend/public/models/kenney/CREDITS.txt` and
`frontend/public/audio/guns/CREDITS.txt`.

## Reference assets

The user supplied and approved the source images in
[assets/references](assets/references/). They are source references. Keep them
outside Vite’s public directory. The original four-person crew photo remains
outside the repository. Ask before copying other private reference files into
the repo or publishing imagery to a hosting or asset service.

## Deployment

The Vercel project is `vibecoding-game`. Its root is the repository root and
`vercel.json` builds and serves `frontend/dist`. The single-player campaign
requires only the static frontend. Leave the legacy Fly service alone unless
the user authorizes a cloud change. Verify the project and final URL when the
user requests a deployment.
