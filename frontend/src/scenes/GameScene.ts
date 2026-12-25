import Phaser from "phaser";
import { CITY_MAP, raycast, ZOMBIE_GATES } from "../../../shared/cityMap";
import { weaponStats } from "../../../shared/weapons";
import { EPSTEIN } from "../../../shared/enemies";
import { MEGHAN } from "../../../shared/campaign";
import { jumpHeight, MOVEMENT_STEP, type Pose } from "../../../shared/movement";
import { shortestAngle, smoothPose } from "./smoothPose";
import { ALLIES, Campaign } from "../Campaign";
import { WeaponViewmodel } from "./WeaponViewmodel";
import { WeaponAudio } from "./WeaponAudio";
import { CombatHud } from "./CombatHud";
import { drawCityMinimap, drawStreet, MINIMAP_SCALE } from "./cityStreets";
import { TouchControls } from "../touchControls";
import { BillboardLayer, zombieTexture, type CharacterTexture } from "./CharacterSprites";

const VIEW_WIDTH = 1920;
const VIEW_HEIGHT = 1080;
const VIEW_SCALE = VIEW_WIDTH / 960;
const FOV = Math.PI / 2.8;
const HORIZON = VIEW_HEIGHT / 2;
const LOOK_SENSITIVITY = 0.003;
const MAX_PITCH = 0.42;

function viewHorizon(camera: Pose) {
  return HORIZON + Math.tan(camera.pitch ?? 0) * VIEW_HEIGHT * 0.82;
}
function airOffset(camera: Pose, depth: number, targetAirTime?: number) {
  return (jumpHeight(camera.airTime) - jumpHeight(targetAirTime)) *
    Math.min(VIEW_HEIGHT * 1.5, VIEW_HEIGHT * 0.82 / Math.max(0.14, depth));
}
const WALL_COLUMNS = 800;
const COLUMN_WIDTH = VIEW_WIDTH / WALL_COLUMNS;
const CITY_WIDTH = CITY_MAP[0].length;
const GATES_BY_TILE = new Map<number, (typeof ZOMBIE_GATES)[number]>(
  ZOMBIE_GATES.map((gate) => [gate.y * CITY_WIDTH + gate.x, gate]),
);
const WALL_ANGLES = Array.from({ length: WALL_COLUMNS }, (_, column) => {
  const offset = ((column + 0.5) / WALL_COLUMNS - 0.5) * FOV;
  return { offset, correction: Math.cos(offset) };
});

const GRAHAM_LABEL = "GRAHAM";
const ALLY_TEXTURES: Record<keyof typeof ALLIES, CharacterTexture> = {
  ben: "ben",
  doug: "doug",
  louis: "louis",
  aiden: "aiden",
};

export class GameScene extends Phaser.Scene {
  private worldGraphics!: Phaser.GameObjects.Graphics;
  private actorGraphics!: Phaser.GameObjects.Graphics;
  private scenery!: Phaser.GameObjects.Graphics;
  private billboards!: BillboardLayer;
  private viewmodel!: WeaponViewmodel;
  private weaponAudio!: WeaponAudio;
  private touch!: TouchControls;
  private readonly touchLayout = matchMedia("(any-pointer: coarse)");
  private minimap!: Phaser.GameObjects.Container;
  private minimapMarkers!: Phaser.GameObjects.Graphics;
  private menuContainer!: Phaser.GameObjects.Container;
  private combatHud!: CombatHud;
  private keys = new Set<string>();
  private jumpRequested = false;
  private pointerFiring = false;
  private mode: "menu" | "playing" | "finished" = "menu";
  private campaign = new Campaign();
  private stepTime = 0;
  private shotFlash = 0;
  private hitFlash = 0;
  private readonly depthBuffer = new Float32Array(WALL_COLUMNS);
  private renderedScenery?: Pose;
  private zombiePoses = new WeakMap<object, Pose>();
  private readonly briefing = document.querySelector<HTMLDialogElement>("#briefing")!;

  constructor() {
    super("game");
  }

  preload() {
    WeaponViewmodel.preload(this);
    WeaponAudio.preload(this);
    BillboardLayer.preload(this);
  }

  create() {
    this.scenery = this.add.graphics().setDepth(-1).setVisible(false);
    this.actorGraphics = this.add.graphics().setDepth(0);
    this.billboards = new BillboardLayer(this, 1);
    this.worldGraphics = this.add.graphics().setDepth(2);
    this.viewmodel = new WeaponViewmodel(this, VIEW_SCALE);
    this.weaponAudio = new WeaponAudio(this);
    const minimapBase = this.add.graphics();
    drawCityMinimap(minimapBase);
    this.minimapMarkers = this.add.graphics();
    const north = this.add.text(3, 2, "N", {
      color: "#ffffff", fontFamily: "system-ui, sans-serif", fontSize: "12px", stroke: "#15212f", strokeThickness: 3,
    });
    this.minimap = this.add.container(VIEW_WIDTH - 304, 52, [minimapBase, this.minimapMarkers, north])
      .setScale(VIEW_SCALE).setDepth(10).setVisible(false);
    this.drawMenu();
    this.touch = new TouchControls({
      start: () => this.startGame(),
      pickup: () => this.interact(),
      fire: () => this.fire(),
      jump: () => this.jump(),
    });

    this.combatHud = new CombatHud(this, VIEW_WIDTH, VIEW_HEIGHT);
    this.combatHud.setTouchLayout(this.touchLayout.matches);

    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (this.briefing.open) return;
      const key = event.key.toLowerCase();
      if (this.mode === "playing" && key === " ") {
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        if (!event.repeat) this.jump();
        return;
      }
      this.keys.add(key);
      if (this.mode === "menu" && event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) {
        this.startGame();
      } else if (
        this.mode === "finished" &&
        event.key.toLowerCase() === "r"
      ) {
        this.startGame();
      } else if (this.mode === "playing" && event.key.toLowerCase() === "e" && !event.repeat) {
        this.interact();
      }
    });

    this.input.keyboard?.on("keyup", (event: KeyboardEvent) => {
      this.keys.delete(event.key.toLowerCase());
    });

    this.game.events.on(Phaser.Core.Events.BLUR, this.clearInput, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.clearInput, this);
      document.removeEventListener("visibilitychange", onVisibility);
      this.touchLayout.removeEventListener("change", onTouchLayout);
      this.touch.destroy();
      pointerEvents.abort();
      this.releasePointerLock();
    });
    const onVisibility = () => { if (document.hidden) this.clearInput(); };
    const onTouchLayout = () => {
      this.clearInput();
      this.combatHud.setTouchLayout(this.touchLayout.matches);
    };
    document.addEventListener("visibilitychange", onVisibility);
    this.touchLayout.addEventListener("change", onTouchLayout);

    const pointerEvents = new AbortController();
    const { signal } = pointerEvents;
    const canvas = this.game.canvas;
    canvas.addEventListener("pointermove", (event) => {
      if (this.mode !== "playing" || event.pointerType !== "mouse") return;
      const player = this.campaign.graham;
      player.angle = shortestAngle(player.angle + event.movementX * LOOK_SENSITIVITY);
      player.pitch = Phaser.Math.Clamp(player.pitch - event.movementY * LOOK_SENSITIVITY, -MAX_PITCH, MAX_PITCH);
    }, { signal });
    canvas.addEventListener("pointerdown", async (event) => {
      if (this.mode !== "playing" || event.pointerType !== "mouse" || event.button !== 0) return;
      this.pointerFiring = true;
      this.fire();
      if (document.pointerLockElement === canvas) return;
      try {
        await canvas.requestPointerLock?.();
      } catch {
        // Embedded browsers can reject pointer lock. In-canvas motion still works.
      }
    }, { signal });
    const releaseFire = (event: PointerEvent) => {
      if (event.pointerType === "mouse") this.pointerFiring = false;
    };
    window.addEventListener("pointerup", releaseFire, { signal });
    window.addEventListener("pointercancel", releaseFire, { signal });
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement !== canvas) this.clearInput();
      else if (this.mode !== "playing") this.releasePointerLock();
    }, { signal });

    this.briefing.addEventListener("close", () => {
      if (this.briefing.returnValue === "start") this.startGame();
    }, { once: true });
    this.briefing.showModal();
  }

  update(_time: number, deltaMs: number) {
    if (this.mode !== "playing") return;

    const delta = Math.min(deltaMs / 1000, 0.05);
    this.shotFlash = Math.max(0, this.shotFlash - delta);
    this.hitFlash = Math.max(0, this.hitFlash - delta);
    this.stepTime += delta;
    while (this.stepTime >= MOVEMENT_STEP) {
      this.campaign.advance(this.readInput());
      this.jumpRequested = false;
      this.stepTime -= MOVEMENT_STEP;
    }
    if (this.pointerFiring || this.touch.firing) this.fire();
    const player = this.campaign.graham;
    this.renderWorld(player, delta);
    this.viewmodel.draw(player.weaponType, this.shotFlash, player.health > 0);
    this.updateMinimap(player);
    if (player.health > 0) this.drawCrosshair();
    this.updateHud();

    if (this.campaign.finished) this.finishGame(this.campaign.stage === "cleared");
  }

  private drawMenu() {
    this.worldGraphics.clear();
    const g = this.worldGraphics;
    const s = VIEW_SCALE;
    g.fillStyle(0x111923).fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    g.lineStyle(1, 0x3c6070, 0.3);
    for (let y = 0; y < VIEW_HEIGHT; y += 30 * s) g.lineBetween(0, y, VIEW_WIDTH, y);
    for (let x = 0; x < VIEW_WIDTH; x += 30 * s) g.lineBetween(x, 0, x, VIEW_HEIGHT);
    g.lineStyle(2, 0x83b2b6, 0.26);
    for (const radius of [41, 64, 86]) {
      g.strokeCircle(825 * s, 91 * s, radius * s);
    }
    g.lineBetween(729 * s, 91 * s, 921 * s, 91 * s).lineBetween(825 * s, 0, 825 * s, 179 * s);
    g.fillStyle(0x0d141e, 0.93).fillRect(0, 154 * s, VIEW_WIDTH, 280 * s);
    g.fillStyle(0xeabe78).fillRect(63 * s, 27 * s, 58 * s, 3 * s);

    this.menuContainer = this.add.container(0, 0).setDepth(5);
    this.menuContainer.add(
      this.add
        .text(62 * s, 76 * s, "AFTER THE SIRENS", {
          color: "#f4f1e8",
          fontFamily: "system-ui, sans-serif",
          fontSize: `${53 * s}px`,
          fontStyle: "bold",
          letterSpacing: 1,
        })
        .setOrigin(0, 0.5),
    );
    this.menuContainer.add(
      this.add
        .text(64 * s, 119 * s, "OPERATION 01   /   MEGHAN EXTRACTION", {
          color: "#b4c2be",
          fontFamily: "system-ui, sans-serif",
          fontSize: `${13 * s}px`,
          letterSpacing: 2,
        })
        .setOrigin(0, 0.5),
    );
    const portrait = this.add.image(VIEW_WIDTH / 2, 268 * s, "graham");
    portrait.setScale((384 * s) / portrait.height);
    const name = this.add.text(VIEW_WIDTH / 2, 470 * s, GRAHAM_LABEL, {
      color: "#f4f1e8", fontFamily: "system-ui, sans-serif", fontSize: `${16 * s}px`, fontStyle: "bold",
    }).setOrigin(0.5);
    const start = this.add.rectangle(VIEW_WIDTH / 2, 530 * s, 254 * s, 47 * s, 0xeab679)
      .setInteractive({ useHandCursor: true });
    start.on("pointerdown", () => this.startGame());
    const startLabel = this.add.text(VIEW_WIDTH / 2, 530 * s, "START CAMPAIGN", {
      color: "#111820", fontFamily: "system-ui, sans-serif", fontSize: `${14 * s}px`, fontStyle: "bold",
    }).setOrigin(0.5);
    this.menuContainer.add([portrait, name, start, startLabel]);
    this.menuContainer.add(
      this.add
        .text(
          VIEW_WIDTH / 2,
          572 * s,
          this.touchLayout.matches
            ? "TOUCH CONTROLS · ROTATE FOR A WIDER VIEW"
            : "WASD MOVE    TRACKPAD / MOUSE LOOK    SPACE JUMP    CLICK FIRE    E INTERACT",
          {
            color: "#d3d8d1",
            fontFamily: "system-ui, sans-serif",
            fontSize: `${11 * s}px`,
            letterSpacing: 1,
          },
        )
        .setOrigin(0.5),
    );
  }

  private startGame() {
    if (this.mode === "playing" || this.briefing.open) return;
    this.campaign = new Campaign();
    this.mode = "playing";
    this.clearInput();
    this.touch.setPhase("playing");
    this.stepTime = 0;
    this.shotFlash = 0;
    this.hitFlash = 0;
    this.renderedScenery = undefined;
    this.zombiePoses = new WeakMap();
    this.scenery.setVisible(true);
    this.billboards.setVisible(true);
    this.viewmodel.setVisible(true);
    this.minimap.setVisible(true);
    this.menuContainer.setVisible(false);
    this.combatHud.start();
  }

  private clearInput() {
    this.keys.clear();
    this.jumpRequested = false;
    this.pointerFiring = false;
    this.touch.reset();
  }

  private releasePointerLock() {
    if (document.pointerLockElement === this.game.canvas) document.exitPointerLock();
  }

  private readInput() {
    const touch = this.touch.input;
    const combine = (positive: string, negative: string, analog: number) =>
      Phaser.Math.Clamp(Number(this.keys.has(positive)) - Number(this.keys.has(negative)) + analog, -1, 1);
    return {
      forward: combine("w", "s", touch.forward),
      strafe: combine("d", "a", touch.strafe),
      turn: touch.turn,
      jump: this.jumpRequested,
    };
  }

  private jump() {
    if (this.mode === "playing") this.jumpRequested = true;
  }

  private fire() {
    if (this.mode !== "playing") return;
    const shot = this.campaign.fire();
    if (!shot) return;
    this.shotFlash = 0.09;
    if (shot.hit) this.hitFlash = 0.16;
    this.weaponAudio.playShot(shot.weaponType);
  }

  private interact() {
    if (this.mode === "playing") this.campaign.interaction?.perform();
  }

  private renderWorld(camera: Pose, delta: number) {
    const previous = this.renderedScenery;
    if (!previous || previous.x !== camera.x || previous.y !== camera.y ||
        previous.angle !== camera.angle || previous.pitch !== camera.pitch || previous.airTime !== camera.airTime) {
      this.renderScenery(camera);
      this.renderedScenery = { ...camera };
    }
    this.actorGraphics.clear();
    this.worldGraphics.clear();
    this.billboards.begin();
    this.drawWeaponPickups(camera);
    this.drawMeghan(camera);
    this.drawZombies(camera, delta);
    this.drawAllies(camera);
  }

  private renderScenery(camera: Pose) {
    const graphics = this.scenery;
    const horizon = viewHorizon(camera);
    const eye = 0.5 + jumpHeight(camera.airTime);
    graphics.clear();
    graphics.fillStyle(0x79afd5, 1);
    graphics.fillRect(0, 0, VIEW_WIDTH, horizon);
    for (let band = 0; band < 12; band++) {
      const height = horizon / 12;
      graphics.fillStyle(0xf5dcc1, 0.58 * (band / 12) ** 2);
      graphics.fillRect(0, band * height, VIEW_WIDTH, height + 1);
    }
    drawStreet(graphics, camera, VIEW_WIDTH, VIEW_HEIGHT, FOV, horizon);

    for (let column = 0; column < WALL_COLUMNS; column += 1) {
      const { offset, correction } = WALL_ANGLES[column];
      const rayAngle = camera.angle + offset;
      const { distance, tile, along, hitVertical, cellX, cellY } = raycast(camera.x, camera.y, rayAngle);
      const correctedDistance = Math.max(
        0.14,
        distance * correction,
      );
      this.depthBuffer[column] = correctedDistance;

      const groundHeight = Math.min(
        VIEW_HEIGHT * 1.5,
        (VIEW_HEIGHT * 0.82) / correctedDistance,
      );
      const height = groundHeight * (tile === "4" ? 2.15 : tile === "3" ? 1.68 : tile === "2" ? 1.4 : 0.58);
      const top = horizon + groundHeight * eye - height;
      const shade = Math.max(0.72, 1 - distance / 87);
      const base =
        tile === "2"
          ? [198, 119, 92]
          : tile === "3"
            ? [123, 169, 169]
            : tile === "4" ? [211, 186, 147] : [137, 153, 166];
      const faceShade = hitVertical ? 0.88 : 1;
      const u = along - Math.floor(along);
      const x = column * COLUMN_WIDTH;
      graphics.fillStyle(
        Phaser.Display.Color.GetColor(
          Math.floor(base[0] * shade * faceShade),
          Math.floor(base[1] * shade * faceShade),
          Math.floor(base[2] * shade * faceShade),
        ),
        1,
      );
      graphics.fillRect(x, top, COLUMN_WIDTH + 0.6, height);
      graphics.fillStyle(0x274154, 0.26);
      graphics.fillRect(x, top, COLUMN_WIDTH + 0.6, Math.max(2, height * 0.035));
      if (u < 0.04) graphics.fillRect(x, top, COLUMN_WIDTH + 0.6, height);
      const gate = GATES_BY_TILE.get(cellY * CITY_WIDTH + cellX);
      const gateFacing = gate && (hitVertical ?
        gate.dx * Math.cos(rayAngle) < 0 : gate.dy * Math.sin(rayAngle) < 0);
      if (tile !== "1") {
        const floors = tile === "4" ? 3 : 2;
        if (u > 0.17 && u < 0.83) {
          for (let floor = 0; floor < floors; floor++) {
            if (gateFacing && floor === floors - 1) continue;
            const story = height / floors;
            const y = top + (floor + 0.26) * story;
            graphics.fillStyle(0x36576a);
            graphics.fillRect(x, y, COLUMN_WIDTH + 0.6, story * 0.47);
            if (Math.abs(u - 0.5) > 0.035) {
              graphics.fillStyle(0xa6cbd5, faceShade);
              graphics.fillRect(x, y + story * 0.05, COLUMN_WIDTH + 0.6, story * 0.29);
            }
          }
        }
        if (gateFacing && u > 0.03 && u < 0.97) {
          graphics.fillStyle(0xe68b51);
          graphics.fillRect(x, top + height - groundHeight * 0.81, COLUMN_WIDTH + 0.6, groundHeight * 0.81);
          if (u > 0.08 && u < 0.92) {
            graphics.fillStyle(0x263743);
            graphics.fillRect(x, top + height - groundHeight * 0.73, COLUMN_WIDTH + 0.6, groundHeight * 0.73);
          }
        }
      }
    }

  }

  private updateMinimap(camera: Pose) {
    const graphics = this.minimapMarkers;
    const scale = MINIMAP_SCALE;
    graphics.clear();
    for (const ally of Object.values(ALLIES)) {
      graphics.fillStyle(0x68d8db).fillCircle(ally.x * scale, ally.y * scale, 2.5);
    }
    for (const pickup of this.campaign.weaponPickups.values()) {
      graphics.fillStyle(weaponStats(pickup.weaponType).color)
        .fillRect(pickup.x * scale - 2, pickup.y * scale - 2, 4, 4);
    }
    const boss = this.campaign.zombies.get(EPSTEIN.id);
    if (boss) {
      graphics.fillStyle(0xfb688a).fillCircle(boss.x * scale, boss.y * scale, 3);
    }
    if (this.campaign.stage === "extract") {
      const { x, y } = ALLIES.aiden;
      graphics.fillStyle(0xbdf894).fillRect(x * scale - 3, y * scale - 3, 6, 6);
    } else if (this.campaign.meghanLocated) {
      graphics.fillStyle(this.campaign.stage === "rescue" ? 0xbdf894 : 0x639a71)
        .fillCircle(MEGHAN.x * scale, MEGHAN.y * scale, 3.5);
    }
    graphics.fillStyle(0xffffff).fillCircle(camera.x * scale, camera.y * scale, 3);
    graphics.lineStyle(2, 0xffffff).lineBetween(
      camera.x * scale, camera.y * scale,
      camera.x * scale + 7 * Math.cos(camera.angle),
      camera.y * scale + 7 * Math.sin(camera.angle),
    );
  }

  private drawMeghan(camera: Pose) {
    if (!this.campaign.meghanLocated) return;
    const extracting = this.campaign.stage === "extract";
    const location = extracting ? { x: ALLIES.aiden.x + 0.9, y: ALLIES.aiden.y } : MEGHAN;
    const dx = location.x - camera.x;
    const dy = location.y - camera.y;
    const distance = Math.hypot(dx, dy);
    const angle = shortestAngle(Math.atan2(dy, dx) - camera.angle);
    if (distance < 0.3 || Math.abs(angle) >= FOV / 2) return;
    const x = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
    const column = Math.floor(x / COLUMN_WIDTH);
    if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.08) return;
    const size = Math.min(250, 325 / distance) * VIEW_SCALE;
    const ground = viewHorizon(camera) + size * 0.5 + airOffset(camera, distance * Math.cos(angle));
    const color = extracting || this.campaign.stage === "rescue" ? 0xbdf894 : 0x639a71;
    this.actorGraphics.fillStyle(0x1b382a, 0.4).fillEllipse(x, ground, size * 0.28, size * 0.07);
    this.billboards.draw("meghan", x, ground, size, distance);
    const markerY = ground - size - 10 * VIEW_SCALE;
    this.worldGraphics.fillStyle(color).fillTriangle(
      x - 6 * VIEW_SCALE, markerY - 5 * VIEW_SCALE,
      x + 6 * VIEW_SCALE, markerY - 5 * VIEW_SCALE,
      x, markerY + 3 * VIEW_SCALE,
    );
  }

  private drawZombies(camera: Pose, delta: number) {
    const horizon = viewHorizon(camera);
    const visible = [...this.campaign.zombies.entries()]
      .map(([id, zombie]) => {
        const pose = smoothPose(this.zombiePoses.get(zombie), { x: zombie.x, y: zombie.y, angle: 0 }, delta);
        this.zombiePoses.set(zombie, pose);
        const dx = pose.x - camera.x;
        const dy = pose.y - camera.y;
        const distance = Math.hypot(dx, dy);
        const angle = shortestAngle(Math.atan2(dy, dx) - camera.angle);
        return { id, zombie, boss: id === EPSTEIN.id, distance, angle };
      })
      .filter(
        ({ distance, angle }) =>
          distance > 0.2 && Math.abs(angle) < FOV / 2 + 0.1,
      )
      .sort((first, second) => second.distance - first.distance);

    for (const { id, zombie, boss, distance, angle } of visible) {
      const screenX = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
      const column = Phaser.Math.Clamp(
        Math.floor(screenX / COLUMN_WIDTH),
        0,
        this.depthBuffer.length - 1,
      );
      if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.12) {
        continue;
      }

      const groundSize = Math.min(300, 350 / distance) * VIEW_SCALE;
      const size = groundSize * (boss ? 1.32 : 1);
      const bob = Math.sin(performance.now() / 250 + zombie.x) * size * 0.015;
      const ground = horizon + groundSize * 0.48 + airOffset(camera, distance * Math.cos(angle)) + bob;
      this.actorGraphics.fillStyle(0x070b0d, 0.38);
      this.actorGraphics.fillEllipse(screenX, ground, size * 0.28, size * 0.08);
      this.billboards.draw(boss ? "epstein" : zombieTexture(id), screenX, ground, size, distance);
    }
  }

  private drawAllies(camera: Pose) {
    const horizon = viewHorizon(camera);
    const graphics = this.worldGraphics;
    for (const id of Object.keys(ALLIES) as (keyof typeof ALLIES)[]) {
      const ally = ALLIES[id];
      const dx = ally.x - camera.x;
      const dy = ally.y - camera.y;
      const distance = Math.hypot(dx, dy);
      const angle = shortestAngle(Math.atan2(dy, dx) - camera.angle);
      if (distance < 0.25 || Math.abs(angle) > FOV / 2 + 0.08) {
        continue;
      }

      const screenX = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
      const column = Phaser.Math.Clamp(
        Math.floor(screenX / COLUMN_WIDTH),
        0,
        this.depthBuffer.length - 1,
      );
      if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.12) {
        continue;
      }

      const size = Math.min(230, 260 / distance) * VIEW_SCALE;
      const depth = distance * Math.cos(angle);
      const ground = horizon + size * 0.42 + airOffset(camera, depth);
      if (id === "aiden") {
        this.actorGraphics.fillStyle(0x24353f).fillRoundedRect(screenX - size * 0.95, ground - size * 0.62, size * 1.5, size * 0.59, size * 0.07);
        this.actorGraphics.fillStyle(0x7e9ca2).fillRect(screenX - size * 0.84, ground - size * 0.55, size * 0.38, size * 0.21);
        this.actorGraphics.fillStyle(0x131c22).fillCircle(screenX - size * 0.66, ground, size * 0.12)
          .fillCircle(screenX + size * 0.34, ground, size * 0.12);
      }
      this.actorGraphics.fillStyle(0x070b0d, 0.36);
      this.actorGraphics.fillEllipse(screenX, ground, size * 0.3, size * 0.08);
      this.billboards.draw(ALLY_TEXTURES[id], screenX, ground, size, distance);
      const markerY = ground - size - 8 * VIEW_SCALE;
      graphics.fillStyle(id === "aiden" && this.campaign.stage === "extract" ? 0xbdf894 : 0x68d8db)
        .fillTriangle(
          screenX - 5 * VIEW_SCALE, markerY - 4 * VIEW_SCALE,
          screenX + 5 * VIEW_SCALE, markerY - 4 * VIEW_SCALE,
          screenX, markerY + 3 * VIEW_SCALE,
        );
    }
  }

  private drawWeaponPickups(camera: Pose) {
    const pickups = this.campaign.weaponPickups;
    const graphics = this.worldGraphics;
    const visible = [...pickups.values()]
      .map((pickup) => {
        const dx = pickup.x - camera.x;
        const dy = pickup.y - camera.y;
        return {
          pickup,
          distance: Math.hypot(dx, dy),
          angle: shortestAngle(Math.atan2(dy, dx) - camera.angle),
        };
      })
      .filter(
        ({ angle, distance }) => distance > 0.25 && Math.abs(angle) < FOV / 2,
      )
      .sort((a, b) => b.distance - a.distance);

    for (const { pickup, distance, angle } of visible) {
      const screenX = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
      const column = Phaser.Math.Clamp(
        Math.floor(screenX / COLUMN_WIDTH),
        0,
        this.depthBuffer.length - 1,
      );
      if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.12) continue;
      const scale = Math.min(1.3, 1.4 / distance) * VIEW_SCALE;
      const y = viewHorizon(camera) + Math.min(150, 190 / distance) * VIEW_SCALE + airOffset(camera, distance * Math.cos(angle));
      graphics.fillStyle(0x111619, 0.9);
      graphics.fillRoundedRect(
        screenX - 25 * scale,
        y - 9 * scale,
        50 * scale,
        18 * scale,
        4 * scale,
      );
      graphics.fillStyle(weaponStats(pickup.weaponType).color, 1);
      graphics.fillTriangle(
        screenX - 5 * scale, y - 23 * scale,
        screenX + 5 * scale, y - 23 * scale,
        screenX, y - 15 * scale,
      );
      graphics.fillRect(screenX - 18 * scale, y - 3 * scale, 36 * scale, 6 * scale);
      graphics.fillStyle(0x1a2023, 1);
      graphics.fillRect(screenX - 7 * scale, y + 2 * scale, 6 * scale, 8 * scale);
    }
  }

  private drawCrosshair() {
    const g = this.worldGraphics;
    const x = VIEW_WIDTH / 2;
    const y = HORIZON;
    const s = VIEW_SCALE;
    const gap = (4 + (this.shotFlash > 0 ? 3 : 0)) * s;
    const drawTicks = () => {
      g.lineBetween(x - gap - 7 * s, y, x - gap, y);
      g.lineBetween(x + gap, y, x + gap + 7 * s, y);
      g.lineBetween(x, y - gap - 7 * s, x, y - gap);
      g.lineBetween(x, y + gap, x, y + gap + 7 * s);
    };
    g.lineStyle(4 * s, 0x101923, 0.92);
    drawTicks();
    g.lineStyle(2 * s, 0xe5eee3, 0.98);
    drawTicks();
    if (this.hitFlash > 0) {
      g.lineStyle(2 * s, 0xff7766, 1);
      for (const dx of [-1, 1]) {
        for (const dy of [-1, 1]) g.lineBetween(x + dx * 5 * s, y + dy * 5 * s, x + dx * 10 * s, y + dy * 10 * s);
      }
    }
  }

  private updateHud() {
    const { graham, stage, dispatch, zombies, undeadRemaining } = this.campaign;
    const boss = zombies.get(EPSTEIN.id);
    const action = this.campaign.interaction?.label;
    const objective = {
      horde: `CLEAR THE STREETS  /  ${undeadRemaining} LEFT`,
      boss: "DEFEAT JEFFREY EPSTEIN",
      rescue: "RESCUE MEGHAN  /  GREEN MARKER",
      extract: "MEET AIDEN AT THE VAN",
      cleared: "EXTRACTED",
      overrun: "GRAHAM IS DOWN",
    }[stage];
    const alive = graham.health > 0;
    const weapon = graham.weaponType;
    if (this.touchLayout.matches) {
      this.touch.updateCombat(`${weapon.toUpperCase()} · ${graham.health} HP · ${graham.points} PTS\n${objective}\n${dispatch}`, alive, action);
    }
    this.combatHud.render({
      health: graham.health, alive, fighter: GRAHAM_LABEL, weapon,
      weaponColor: weaponStats(weapon).color, points: graham.points, kills: graham.kills,
      objective, dispatch,
      boss: boss ? `EPSTEIN   /   ${boss.health} HP` : "", bossRatio: (boss?.health ?? 0) / EPSTEIN.health,
      prompt: action && !this.touchLayout.matches ? `[ E ]   ${action.toUpperCase()}` : "",
    });
  }

  private finishGame(won: boolean) {
    this.mode = "finished";
    this.releasePointerLock();
    this.clearInput();
    this.touch.setPhase("finished");
    const { kills, points } = this.campaign.graham;
    const prompt = this.touchLayout.matches ? "TAP RETRY BELOW" : won ? "PRESS R TO REPLAY" : "PRESS R TO RETRY";
    this.billboards.begin();
    this.actorGraphics.clear();
    this.combatHud.finish(won, points, kills, prompt);
  }
}
