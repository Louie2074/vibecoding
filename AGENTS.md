# Agent instructions

## Project overview

This repository is an npm-workspaces monorepo for a browser-based multiplayer
game:

- `frontend/` is the browser client: Phaser 4, TypeScript, and Vite.
- `backend/` is the authoritative multiplayer server: Colyseus and TypeScript.

The chosen concept is a browser-based multiplayer FPS about four protagonists
in a city fighting zombies. The Phaser client uses a raycast/2.5D view. One
Colyseus `city` room is the shared authoritative game: players, survivor
character claims, movement, health, kills, and zombies belong to room state.
There are four survivor slots; a selected character is held until that client
leaves. The crew, left to right in the reference, is Graham, Ben, Doug, and
Louis. Keep the detailed setting and story open. Do not stereotype a real
neighborhood or the people in the photo.

`shared/gameState.ts` is the wire schema used by both the frontend and backend.
Add or change synchronized fields there rather than defining duplicate schemas.
Keep new wire fields at the end. The browser decodes the server's schema so
both services can roll forward separately.

The reference photo is outside the repository and should stay there by default.
Do not copy or commit the original photo, or upload it to a hosting or asset
service, unless the user explicitly approves that. When the local reference is
unavailable to an agent, use clearly marked placeholders or ask for a shareable
reference; never invent specific likeness details.

The current frontend scaffold uses Phaser 4, which is a 2D engine. Before
implementing a true 3D first-person camera, explain the tradeoff and confirm
whether to keep Phaser for a raycast/2.5D FPS or switch to a 3D engine such as
Three.js. Do not silently change the selected engine.

The backend uses TypeScript because Colyseus is a Node.js server framework and
does not provide an official Go server. Do not replace it with Go or another
networking stack without first confirming the change with the user.

## Development

- Use Node.js 22 or newer and npm workspaces.
- Install from the repository root with `npm ci`.
- Run both local processes with `npm run dev`.
- Run the frontend or backend alone with `npm run dev:frontend` or
  `npm run dev:backend`.
- Before finishing code changes, run `npm run build` and
  `npm run typecheck` from the repository root.
- Keep the committed root `package-lock.json` in sync with workspace manifests.
  Do not commit `node_modules`, build output, or local `.env` files.

The frontend reads `VITE_GAME_SERVER_URL`. Local development defaults to
`http://localhost:2567`; production currently falls back to the Fly app URL.
Prefer the configured environment variable when deploying to another endpoint.
Use HTTPS in production so the Colyseus client uses secure WebSockets.

## Deployment layout

- Vercel project: `vibecoding-game`. Its project root is the repository root;
  `vercel.json` builds `@multiplayer-game/frontend` and serves `frontend/dist`.
- Fly app: `vibecoding-game-server`. Its config and Dockerfile are in
  `backend/`; deploy from the repository root so the Docker build can access
  the workspace manifests and lockfile.
- Keep the Fly service on port `2567` and preserve the `/health` check unless
  its server route is changed at the same time.
- Keep at least one Fly Machine running for the real-time service. Automatically
  stopping the only Machine disconnects live rooms and prevents new joins.
- The current Fly primary region is `iad`; do not switch to a deprecated region.

Do not deploy, create cloud resources, change production settings, or publish
secrets unless the user asks for that operation. Before a deployment, verify
the target app/project and its config. After a Fly deployment, check Machine
state, health checks, and the public health endpoint; after a Vercel deployment,
check the final deployment state and URL.

For authorized production releases, push `main` for the Vercel Git deployment
and deploy the corresponding backend revision to Fly. A Git push alone does
not deploy Fly.

## Secrets and environment

- Never put credentials, API tokens, or production secret values in source,
  `.env.example`, logs, or commits.
- Add only safe placeholder values and variable names to `.env.example` files.
- Configure production variables in the hosting provider's environment settings.
- Treat Colyseus room state and message payloads as untrusted client input; the
  server must validate and own authoritative gameplay state.
