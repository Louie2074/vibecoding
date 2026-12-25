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

## Play

Use **WASD** to move and the **trackpad or mouse** to look. Press **Space** to
jump, **left-click** to fire, and press **E** to interact. Click the game to
capture the pointer for continuous aiming. Press **Esc** to release it.
On a phone, including mobile Chrome, drag the Move and Turn pads and use the
Fire, Jump, and action buttons. Rotate to landscape for a wider view. The
minimap marks nearby objectives and supplies. The sound setting is saved in
your browser.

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
The campaign runs locally in the browser. Run `npm test`, `npm run typecheck`,
and `npm run build` from the repository root.

- `frontend/` contains the Phaser scene, local campaign simulation, artwork,
  audio, and touch input.
- `shared/` contains the city map, movement, mission constants, and weapon stats.
- `assets/references/` contains the user-supplied source images.

Vercel serves the static build from `frontend/dist`.
