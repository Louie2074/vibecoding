# Multiplayer zombie FPS scaffold

This repository keeps the browser client and authoritative multiplayer server
in separate workspaces:

- `frontend/`: Phaser 4 + TypeScript + Vite; deployed to Vercel.
- `backend/`: Colyseus + TypeScript; deployed to Fly.io.

The chosen game concept is a multiplayer FPS about four protagonists fighting
zombies in a city: Graham, Ben, Doug, and Louis. The avatars are drawn from a
local reference photo; the photo itself is not stored in this repository.
The Phaser prototype uses a raycast/2.5D first-person view:
WASD moves, arrow keys turn, Space jumps, click or F fires, and E interacts. The 32 × 28
city has several streets and alleys. The minimap marks teammates, weapon
pickups, orange zombie entrances, and Meghan’s location in green.

The opening briefing explains why Ben and Graham turned against Paul. In the
mission Louis, Graham, Doug, and Ben must clear 14 zombies, defeat Paul (12 HP,
arriving after 30 seconds), then reach Meghan and press **E** or **Rescue Meghan**
to win together. The run fails if all active survivors are down. A finishing
hit earns 10 points for a regular zombie or 100 for Paul; scores reset on retry.

The four weapons use CC0 Kenney arcade sound effects on server-confirmed
shots. Use **Sound on/off** to mute them. The setting is saved on this browser.

On phones, open the same URL in the browser. Use the **Move** and **Turn**
touch pads and the **Fire**, **Jump**, and **Pick up** buttons. Portrait puts the controls
below the view; landscape overlays them along the sides.
Weapon pickups are shared map objects: a shotgun, rifle, or SMG can be taken
once by the first nearby player who presses **E**. The equipped weapon is shown
in the HUD; each type trades firing speed, range, spread, and damage differently.
A red hit marker confirms that the server registered damage.

All clients join the same Colyseus `city` room. The server owns player movement,
character claims, health, kills, and zombie state. There are four player slots;
a survivor is released when its player disconnects.
The browser predicts its own walking and turning with the same fixed-step
movement and wall collision as the server. It replays unacknowledged inputs
after a state update; the server remains authoritative for movement and shots.

## Local development

Requires Node.js 22 or newer.

```sh
npm install
npm run dev
```

Vite serves the client at `http://localhost:5173`; the Colyseus server listens
at `http://localhost:2567`. Set `VITE_GAME_SERVER_URL` in `frontend/.env` to
override the client endpoint. Use an `https://` endpoint in production; the
Colyseus SDK upgrades to secure WebSockets automatically.

Run `npm test` for the two-client integration test covering crew claims,
movement, pickups, wall-blocked shots, and synchronized damage with every gun.

## Deployment configuration

### Vercel frontend

The root `vercel.json` builds the frontend workspace and serves
`frontend/dist`. Set `VITE_GAME_SERVER_URL` in the Vercel project environment
to the public HTTPS URL of the Fly backend (for example,
`https://your-backend.fly.dev`).

### Fly backend

`backend/fly.toml` and `backend/Dockerfile` configure a single-region Colyseus
service on port 2567. Deploy from the repository root:

```sh
fly deploy --config backend/fly.toml .
```

The configuration keeps one Machine running because sleeping a real-time game
server would disconnect players. It is a starting point, not a scale-out
configuration; multi-Machine Colyseus needs shared presence/driver services
and a suitable public-address strategy.

## Why the backend is TypeScript

Colyseus's supported authoritative server framework runs on Node.js, and its
official SDK supports Phaser clients. There is no official Go Colyseus server
implementation. A Go server would mean replacing Colyseus with a separate
WebSocket/matchmaking/state-sync design, so this scaffold uses TypeScript to
keep the requested Phaser + Colyseus stack coherent. If profiling later shows
the server runtime is a bottleneck, we can measure that and revisit the
architecture.
