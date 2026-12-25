# Agent instructions

## Game

After the Sirens is a single-player browser FPS built with Phaser 4, TypeScript,
and Vite. The Phaser client uses a raycast/2.5D view. Keep Phaser unless the
user confirms a switch after discussing the tradeoff of a true 3D engine.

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
| Louis | Scout who marks Meghan’s location |
| Sam Elstad | Radio contact who guides Graham through the mission |
| Aiden Regan | NPC who waits with the getaway van and gets Graham and Meghan out |
| Jeffrey Epstein | Antagonist and boss who unleashes the zombie army |

Run the campaign entirely in the browser. Keep simulation and mission rules
in the campaign module, separate from Phaser rendering and desktop or touch
input. Use the shared city geometry for movement, wall collision, line of sight,
and rendering. Keep story beats and interaction prompts consistent on desktop
and mobile. The campaign must stay playable in mobile Chrome: start from the
briefing, move and turn with the on-screen pads, fire, jump, interact, and
retry, with health and weapon status still readable beside the touch controls.

## Reference assets

The user supplied and approved adding the three images in
[assets/references](assets/references/). They are source references. Keep them
outside Vite’s public directory. The original four-person crew photo remains
outside the repository. Ask before copying other private reference files into
the repo or publishing imagery to a hosting or asset service.

## Development

- Use Node.js 22 or newer and install from the root with `npm ci`.
- Run `npm run dev` for local development.
- Before finishing code changes, run `npm run build` and `npm run typecheck`.
  Run `npm test` for gameplay and input changes.
- Keep the root lockfile in sync with workspace manifests. Keep credentials,
  local environment files, dependencies, and build outputs out of commits.

## Deployment

The Vercel project is `vibecoding-game`. Its root is the repository root and
`vercel.json` builds and serves `frontend/dist`. The single-player campaign
requires only the static frontend. Leave the legacy Fly service alone unless
the user authorizes a cloud change. Verify the project and final URL when the
user requests a deployment.
