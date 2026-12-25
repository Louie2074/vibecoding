import Phaser from "phaser";
import { Client, type Room } from "@colyseus/sdk";
import type { CityState } from "../../../shared/gameState";
import { CITY_LAYOUT_VERSION, CITY_MAP, hasLineOfSight, mapForVersion, raycast, ZOMBIE_GATES } from "../../../shared/cityMap";
import { PICKUP_RADIUS, weaponStats } from "../../../shared/weapons";
import { PAUL } from "../../../shared/enemies";
import { MEGHAN } from "../../../shared/campaign";
import { shortestAngle, smoothPose, type Pose } from "./smoothPose";
import { WeaponViewmodel } from "./WeaponViewmodel";
import { WeaponAudio } from "./WeaponAudio";
import { drawCityMinimap, drawStreet, MINIMAP_SCALE } from "./cityStreets";
import { MovementPrediction } from "./MovementPrediction";
import { TouchControls } from "../touchControls";

const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 540;
const FOV = Math.PI / 2.8;
const HORIZON = VIEW_HEIGHT / 2;
const WALL_COLUMNS = 320;
const COLUMN_WIDTH = VIEW_WIDTH / WALL_COLUMNS;
const CITY_WIDTH = CITY_MAP[0].length;
const GATES_BY_TILE = new Map<number, (typeof ZOMBIE_GATES)[number]>(
  ZOMBIE_GATES.map((gate) => [gate.y * CITY_WIDTH + gate.x, gate]),
);
const WALL_ANGLES = Array.from({ length: WALL_COLUMNS }, (_, column) => {
  const offset = ((column + 0.5) / WALL_COLUMNS - 0.5) * FOV;
  return { offset, correction: Math.cos(offset) };
});

type Character = {
  label: string;
  skin: number;
  hair: number;
  haircut: "crop" | "part" | "waves" | "fringe" | "curls" | "long";
  faceWidth: number;
  smile: boolean;
  wink?: boolean;
  beard: boolean;
  shirt: number;
  suit: number;
  backdrop: number;
};

const CHARACTERS: Character[] = [
  {
    label: "GRAHAM",
    skin: 0xd99e7b,
    hair: 0x704b36,
    haircut: "crop",
    faceWidth: 1.02,
    smile: false,
    beard: false,
    shirt: 0xf4eee0,
    suit: 0x20252d,
    backdrop: 0x32454b,
  },
  {
    label: "BEN",
    skin: 0xc98f70,
    hair: 0x342722,
    haircut: "part",
    faceWidth: 0.96,
    smile: true,
    beard: true,
    shirt: 0xf4eee0,
    suit: 0x24262b,
    backdrop: 0x4d4141,
  },
  {
    label: "DOUG",
    skin: 0xe3b18f,
    hair: 0x967247,
    haircut: "waves",
    faceWidth: 0.89,
    smile: true,
    beard: false,
    shirt: 0xf5f1e6,
    suit: 0xc8c8bd,
    backdrop: 0x4b4b39,
  },
  {
    label: "LOUIS",
    skin: 0xd5a181,
    hair: 0x292522,
    haircut: "fringe",
    faceWidth: 1.04,
    smile: true,
    beard: false,
    shirt: 0xf4eee0,
    suit: 0x20252d,
    backdrop: 0x354451,
  },
];

const PAUL_PORTRAIT: Character = {
  label: PAUL.name,
  skin: 0xd69a83,
  hair: 0x38291f,
  haircut: "curls",
  faceWidth: 1.08,
  smile: true,
  wink: true,
  beard: false,
  shirt: 0xc9b4a7,
  suit: 0x86465d,
  backdrop: 0x432c43,
};

const MEGHAN_PORTRAIT: Character = {
  label: "Meghan",
  skin: 0xe1ab87,
  hair: 0xc6a267,
  haircut: "long",
  faceWidth: 0.94,
  smile: true,
  beard: false,
  shirt: 0x70b953,
  suit: 0x468e54,
  backdrop: 0x24504e,
};

export class GameScene extends Phaser.Scene {
  private worldGraphics!: Phaser.GameObjects.Graphics;
  private scenery!: Phaser.GameObjects.Graphics;
  private viewmodel!: WeaponViewmodel;
  private weaponAudio!: WeaponAudio;
  private touch!: TouchControls;
  private readonly touchLayout = matchMedia("(any-pointer: coarse)");
  private minimap!: Phaser.GameObjects.Container;
  private minimapMarkers!: Phaser.GameObjects.Graphics;
  private menuContainer!: Phaser.GameObjects.Container;
  private connectionLabel!: Phaser.GameObjects.Text;
  private hudLabel!: Phaser.GameObjects.Text;
  private objectiveLabel!: Phaser.GameObjects.Text;
  private bossLabel!: Phaser.GameObjects.Text;
  private bossMeter!: Phaser.GameObjects.Graphics;
  private lastBossHealth?: number;
  private resultLabel!: Phaser.GameObjects.Text;
  private startButton!: Phaser.GameObjects.Rectangle;
  private startButtonLabel!: Phaser.GameObjects.Text;
  private selectedCardBorders: Phaser.GameObjects.Rectangle[] = [];
  private cardStatusLabels: Phaser.GameObjects.Text[] = [];
  private keys = new Set<string>();
  private selectedCharacter = -1;
  private mode: "menu" | "playing" | "finished" = "menu";
  private room?: Room<any, CityState>;
  private inputElapsed = 0;
  private networkTime = 0;
  private shotReadyAt = 0;
  private shotFlash = 0;
  private hitFlash = 0;
  private readonly depthBuffer = new Float32Array(WALL_COLUMNS);
  private cameraPose?: Pose;
  private movement = new MovementPrediction();
  private renderedScenery?: Pose;
  private actorPoses = new WeakMap<object, Pose>();
  private roomStatus = "Connecting to shared city…";
  private readonly briefing = document.querySelector<HTMLDialogElement>("#briefing")!;

  constructor() {
    super("game");
  }

  preload() {
    WeaponViewmodel.preload(this);
    WeaponAudio.preload(this);
  }

  create() {
    this.scenery = this.add.graphics().setDepth(-1).setVisible(false);
    this.worldGraphics = this.add.graphics();
    this.viewmodel = new WeaponViewmodel(this);
    this.weaponAudio = new WeaponAudio(this);
    const minimapBase = this.add.graphics();
    drawCityMinimap(minimapBase);
    this.minimapMarkers = this.add.graphics();
    const north = this.add.text(3, 2, "N", {
      color: "#ffffff", fontFamily: "system-ui, sans-serif", fontSize: "12px", stroke: "#15212f", strokeThickness: 3,
    });
    this.minimap = this.add.container(808, 26, [minimapBase, this.minimapMarkers, north])
      .setDepth(10).setVisible(false);
    this.drawMenu();
    this.touch = new TouchControls(CHARACTERS.map(({ label }) => label), {
      select: (index) => this.selectCharacter(index),
      start: () => this.startGame(),
      pickup: () => this.interact(),
      fire: () => this.fire(),
    });

    this.connectionLabel = this.add
      .text(VIEW_WIDTH / 2, 511, this.roomStatus, {
        color: "#a9b6b4",
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        letterSpacing: 1,
        stroke: "#182432",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.hudLabel = this.add
      .text(26, 22, "", {
        color: "#f4f1e8",
        fontFamily: "system-ui, sans-serif",
        fontSize: "15px",
        fontStyle: "bold",
        letterSpacing: 1,
        stroke: "#182432",
        strokeThickness: 4,
      })
      .setDepth(10)
      .setVisible(false);

    this.objectiveLabel = this.add.text(26, 46, "", {
      color: "#e8f5d5", fontFamily: "system-ui, sans-serif", fontSize: "14px",
      fontStyle: "bold", stroke: "#182432", strokeThickness: 4,
    }).setDepth(10).setVisible(false);
    this.bossMeter = this.add.graphics().setDepth(10).setVisible(false);
    this.bossLabel = this.add.text(VIEW_WIDTH / 2, 57, "", {
      color: "#ffe8ee", fontFamily: "system-ui, sans-serif", fontSize: "18px",
      fontStyle: "bold", stroke: "#321b2b", strokeThickness: 4,
    }).setOrigin(0.5).setDepth(10).setVisible(false);

    this.resultLabel = this.add
      .text(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, "", {
        color: "#f4f1e8",
        fontFamily: "system-ui, sans-serif",
        fontSize: "30px",
        fontStyle: "bold",
        align: "center",
        stroke: "#10151a",
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);

    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (this.briefing.open) return;
      const key = event.key.toLowerCase();
      this.keys.add(key);
      if (this.mode === "playing" && !event.repeat && this.isMovementKey(key)) {
        this.sendInput();
      }

      if (this.mode === "menu" && event.key === "Enter") {
        this.startGame();
      } else if (
        this.mode === "finished" &&
        event.key.toLowerCase() === "r"
      ) {
        this.startGame();
      } else if (this.mode === "menu" && /^[1-4]$/.test(event.key)) {
        this.selectCharacter(Number(event.key) - 1);
      } else if (this.mode === "playing" && event.key.toLowerCase() === "e" && !event.repeat) {
        this.interact();
      }
    });

    this.input.keyboard?.on("keyup", (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (this.keys.delete(key) && this.mode === "playing" && this.isMovementKey(key)) {
        this.sendInput();
      }
    });

    this.game.events.on(Phaser.Core.Events.BLUR, this.clearInput, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.clearInput, this);
      document.removeEventListener("visibilitychange", onVisibility);
      this.touchLayout.removeEventListener("change", onTouchLayout);
      this.touch.destroy();
    });
    const onVisibility = () => { if (document.hidden) this.clearInput(); };
    const onTouchLayout = () => {
      this.clearInput();
      this.connectionLabel.setVisible(this.mode === "menu" || !this.touchLayout.matches);
    };
    document.addEventListener("visibilitychange", onVisibility);
    this.touchLayout.addEventListener("change", onTouchLayout);

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.mode === "playing" && !pointer.wasTouch) {
        this.fire();
      }
    });

    if (!this.briefing.open) this.briefing.showModal();
    void this.connectToCity();
  }

  update(_time: number, deltaMs: number) {
    if (this.mode !== "playing" || !this.room) {
      return;
    }

    const delta = Math.min(deltaMs / 1000, 0.05);
    this.networkTime += delta;
    this.shotFlash = Math.max(0, this.shotFlash - delta);
    this.hitFlash = Math.max(0, this.hitFlash - delta);
    this.inputElapsed += deltaMs;
    if (this.inputElapsed >= 50) {
      this.inputElapsed %= 50;
      this.sendInput();
    }
    const player = this.getLocalPlayer();
    if (!player) return;
    if (player.inputAck !== undefined && player.alive) {
      const { pose, commands } = this.movement.advance(this.readInput(), delta, mapForVersion(this.room.state.mapVersion));
      if (commands.length) this.room.send("move", commands);
      this.cameraPose = pose ?? player;
    } else {
      this.cameraPose = smoothPose(this.cameraPose, player, delta);
    }
    if (this.keys.has(" ") || this.touch.firing) this.fire();
    this.renderWorld(this.cameraPose, delta);
    this.viewmodel.draw(player.weaponType ?? "pistol", this.shotFlash, player.alive);
    if (this.minimap.visible) this.updateMinimap(this.cameraPose);
    if (player.alive) this.drawCrosshair();
    this.updateHud();

    if (this.room.state.gameOver) {
      this.finishGame(this.room.state.result === "cleared");
    }
  }

  private drawMenu() {
    this.worldGraphics.clear();
    this.worldGraphics.fillStyle(0x111820, 1);
    this.worldGraphics.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.worldGraphics.fillStyle(0x17232c, 1);
    this.worldGraphics.fillRect(0, 0, VIEW_WIDTH, 320);
    this.worldGraphics.fillStyle(0x25282a, 1);
    this.worldGraphics.fillRect(0, 320, VIEW_WIDTH, VIEW_HEIGHT - 320);

    for (let index = 0; index < 9; index += 1) {
      const x = index * 124 - 20;
      const height = 105 + ((index * 37) % 95);
      this.worldGraphics.fillStyle(0x1e2a31, 1);
      this.worldGraphics.fillRect(x, 320 - height, 100, height);
      for (let row = 0; row < 3; row += 1) {
        this.worldGraphics.fillStyle(0x3a4546, 0.55);
        this.worldGraphics.fillRect(x + 16, 342 - height + row * 28, 11, 14);
        this.worldGraphics.fillRect(x + 55, 342 - height + row * 28, 11, 14);
      }
    }

    this.menuContainer = this.add.container(0, 0).setDepth(5);
    this.menuContainer.add(
      this.add
        .text(VIEW_WIDTH / 2, 48, "AFTER THE SIRENS", {
          color: "#f4f1e8",
          fontFamily: "system-ui, sans-serif",
          fontSize: "37px",
          fontStyle: "bold",
          letterSpacing: 4,
        })
        .setOrigin(0.5),
    );
    this.menuContainer.add(
      this.add
        .text(VIEW_WIDTH / 2, 91, "CITY SURVIVAL · FIRST-PERSON PROTOTYPE", {
          color: "#b4c2be",
          fontFamily: "system-ui, sans-serif",
          fontSize: "13px",
          letterSpacing: 2,
        })
        .setOrigin(0.5),
    );
    this.menuContainer.add(
      this.add
        .text(VIEW_WIDTH / 2, 143, "CHOOSE YOUR SURVIVOR", {
          color: "#e9b879",
          fontFamily: "system-ui, sans-serif",
          fontSize: "15px",
          fontStyle: "bold",
          letterSpacing: 2,
        })
        .setOrigin(0.5),
    );

    const cardWidth = 190;
    const cardHeight = 172;
    const gap = 18;
    const rowWidth = cardWidth * CHARACTERS.length + gap * 3;
    const firstX = (VIEW_WIDTH - rowWidth) / 2;

    CHARACTERS.forEach((character, index) => {
      const x = firstX + index * (cardWidth + gap);
      const border = this.add
        .rectangle(x + cardWidth / 2, 258, cardWidth, cardHeight, 0x182229, 0.92)
        .setStrokeStyle(index === this.selectedCharacter ? 3 : 1, 0xe9b879, 1)
        .setInteractive({ useHandCursor: true });
      border.on("pointerdown", () => this.selectCharacter(index));
      this.selectedCardBorders.push(border);

      const portrait = this.add.graphics();
      this.drawPortrait(portrait, x + cardWidth / 2, 237, character, 1);

      const label = this.add
        .text(x + cardWidth / 2, 309, character.label, {
          color: "#f4f1e8",
          fontFamily: "system-ui, sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
          letterSpacing: 1,
        })
        .setOrigin(0.5);

      const subtitle = this.add
        .text(x + cardWidth / 2, 334, "SURVIVOR", {
          color: "#9aaba8",
          fontFamily: "system-ui, sans-serif",
          fontSize: "10px",
          letterSpacing: 2,
        })
        .setOrigin(0.5);
      this.cardStatusLabels.push(subtitle);

      this.menuContainer.add([border, portrait, label, subtitle]);
    });

    this.startButton = this.add
      .rectangle(VIEW_WIDTH / 2, 398, 214, 44, 0xc18a50, 1)
      .setInteractive({ useHandCursor: true });
    this.startButton.on("pointerdown", () => this.startGame());
    this.startButtonLabel = this.add
      .text(VIEW_WIDTH / 2, 398, "ENTER THE CITY", {
        color: "#111820",
        fontFamily: "system-ui, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    this.menuContainer.add([this.startButton, this.startButtonLabel]);
    this.menuContainer.add(
      this.add
        .text(
          VIEW_WIDTH / 2,
          448,
          this.touchLayout.matches
            ? "TOUCH CONTROLS · ROTATE FOR A WIDER VIEW"
            : "W / S MOVE     A / D STRAFE     ← / → TURN     CLICK / SPACE FIRE",
          {
            color: "#d3d8d1",
            fontFamily: "system-ui, sans-serif",
            fontSize: "11px",
            letterSpacing: 1,
          },
        )
        .setOrigin(0.5),
    );
  }

  private drawPortrait(
    graphics: Phaser.GameObjects.Graphics,
    centerX: number,
    centerY: number,
    character: Character,
    scale: number,
  ) {
    const r = (value: number) => value * scale;
    graphics.fillStyle(character.backdrop, 1);
    graphics.fillCircle(centerX, centerY, r(45));
    graphics.fillStyle(0x12191d, 0.26);
    graphics.fillCircle(centerX, centerY, r(39));

    graphics.fillStyle(character.suit, 1);
    graphics.fillRect(centerX - r(36), centerY + r(19), r(72), r(42));
    graphics.fillStyle(character.shirt, 1);
    graphics.fillTriangle(
      centerX - r(17),
      centerY + r(19),
      centerX + r(17),
      centerY + r(19),
      centerX,
      centerY + r(49),
    );
    graphics.fillStyle(0x1a2025, 1);
    graphics.fillTriangle(
      centerX - r(5),
      centerY + r(22),
      centerX + r(5),
      centerY + r(22),
      centerX,
      centerY + r(52),
    );

    this.drawFace(graphics, centerX, centerY - r(4), character, scale);
  }

  private drawFace(g: Phaser.GameObjects.Graphics, x: number, y: number, c: Character, scale: number) {
    const px = (n: number) => x + n * scale * c.faceWidth;
    const py = (n: number) => y + n * scale;
    const ellipse = (cx: number, cy: number, w: number, h: number, color: number, alpha = 1) => {
      g.fillStyle(color, alpha);
      g.fillEllipse(px(cx), py(cy), w * scale * c.faceWidth, h * scale);
    };
    const triangle = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, color: number, alpha = 1) => {
      g.fillStyle(color, alpha);
      g.fillTriangle(px(ax), py(ay), px(bx), py(by), px(cx), py(cy));
    };
    ellipse(0, -8, 48, 46, c.hair);
    if (c.haircut === "long") {
      for (const side of [-1, 1]) {
        ellipse(side * 21, 15, 14, 59, c.hair);
        ellipse(side * 24, 17, 5, 43, 0xecd49b, 0.67);
      }
    }
    ellipse(-21, 5, 7, 12, c.skin);
    ellipse(21, 5, 7, 12, c.skin);
    ellipse(0, 4, 42, 49, c.skin);
    ellipse(-8, 5, 22, 39, 0xffd8b6, 0.29);
    ellipse(11, 8, 17, 35, 0x55302b, 0.16);
    if (c.beard) {
      ellipse(0, 16, 38, 24, c.hair);
      ellipse(0, 12, 23, 15, c.skin);
      ellipse(0, 10, 19, 4, c.hair, 0.78);
    }
    const fringeY = { crop: -18, part: -19, waves: -17, fringe: -14, curls: -20, long: -22 }[c.haircut];
    ellipse(0, fringeY - 5, 47, 19, c.hair);
    ellipse(-10, fringeY - 5, 22, 6, 0xf5cc89, 0.26);
    if (c.haircut === "curls") {
      for (const [cx, cy, width] of [
        [-21, -16, 13], [-18, -26, 17], [-9, -30, 19], [1, -28, 20],
        [12, -29, 17], [21, -23, 16], [22, -13, 11],
      ]) {
        ellipse(cx, cy, width, width * 0.85, c.hair);
        ellipse(cx - 1, cy - 2, width * 0.55, width * 0.34, 0xa7794b, 0.58);
      }
    } else if (c.haircut === "fringe") {
      for (let strand = -16; strand <= 16; strand += 8) {
        triangle(strand - 5, -20, strand + 5, -19, strand + 1, -8 + Math.abs(strand) / 6, c.hair);
      }
    } else if (c.haircut === "waves" || c.haircut === "part") {
      ellipse(-9, -18, 23, 11, c.hair);
      ellipse(12, -17, 20, 12, c.hair);
      ellipse(9, -21, 15, 3, 0xf1cb8a, 0.34);
    }
    for (const side of [-1, 1]) {
      ellipse(side * 9, -4, 10, 2.6, c.hair, 0.83);
      if (c.wink && side === -1) {
        ellipse(side * 9, 1, 8, 1.8, 0x633330);
        continue;
      }
      ellipse(side * 9, 0, 8, c.smile ? 3.4 : 4.8, 0xf4d7c1);
      ellipse(side * 9, 0, 3.6, 4, c.wink ? 0x52748b : 0x29211f);
    }
    triangle(0, -1, -3.6, 10, 3.6, 8, 0x77463d, 0.45);
    ellipse(0, c.beard ? 16 : 15, c.wink ? 23 : c.smile ? 17 : 12, c.wink ? 9 : c.smile ? 7 : 3, 0x633330);
    if (c.smile) ellipse(0, c.beard ? 15 : 13.7, c.wink ? 19 : 14, 2.8, 0xffead8);
  }

  private selectCharacter(index: number) {
    if (!this.room) {
      this.roomStatus = "Waiting for the shared city server…";
      this.connectionLabel.setText(this.roomStatus);
      return;
    }

    const owner = this.getCharacterOwner(index);
    if (owner && owner.sessionId !== this.room.sessionId) {
      this.roomStatus = `${CHARACTERS[index].label} is already taken`;
      this.connectionLabel.setText(this.roomStatus);
      return;
    }

    this.room.send("select-character", { characterIndex: index });
    this.roomStatus = `Claiming ${CHARACTERS[index].label}…`;
    this.connectionLabel.setText(this.roomStatus);
  }

  private refreshCharacterCards() {
    const room = this.room;
    const player = room?.state.players.get(room.sessionId);
    this.selectedCharacter = player?.characterIndex ?? -1;

    const states = this.selectedCardBorders.map((border, cardIndex) => {
      const owner = this.getCharacterOwner(cardIndex);
      const takenByAnother = owner !== undefined && owner.sessionId !== room?.sessionId;
      const selectedByMe = cardIndex === this.selectedCharacter;
      border.setStrokeStyle(
        selectedByMe ? 3 : 1,
        takenByAnother ? 0x58605f : selectedByMe ? 0xe9b879 : 0x667573,
        1,
      );
      border.setFillStyle(takenByAnother ? 0x111719 : 0x182229, takenByAnother ? 0.75 : 0.92);
      this.cardStatusLabels[cardIndex]?.setText(
        takenByAnother ? "IN USE" : selectedByMe ? "SELECTED" : "AVAILABLE",
      );
      this.cardStatusLabels[cardIndex]?.setColor(
        takenByAnother ? "#76817e" : selectedByMe ? "#e9b879" : "#9aaba8",
      );
      return takenByAnother ? "taken" : selectedByMe ? "selected" : "available";
    });

    const canStart = this.selectedCharacter >= 0 && Boolean(room);
    this.startButton.setFillStyle(canStart ? 0xc18a50 : 0x53605d, 1);
    this.startButtonLabel.setText(
      canStart ? "JOIN THE CITY" : room ? "CHOOSE A SURVIVOR" : "CONNECTING…",
    );
    this.touch.updateLobby(this.roomStatus, states, Boolean(room));
  }

  private getCharacterOwner(index: number) {
    if (!this.room) {
      return undefined;
    }
    for (const [sessionId, player] of this.room.state.players.entries()) {
      if (player.characterIndex === index) {
        return { sessionId, player };
      }
    }
    return undefined;
  }

  private startGame() {
    const player = this.getLocalPlayer();
    if (!this.room || !player || player.characterIndex < 0) {
      this.roomStatus = "Choose an available survivor first";
      this.connectionLabel.setText(this.roomStatus);
      return;
    }
    this.room.send(this.mode === "finished" ? "restart" : "start");
  }

  private clearInput() {
    this.keys.clear();
    this.touch.reset();
    if (this.mode === "playing") this.sendInput();
  }

  private isMovementKey(key: string) {
    return ["w", "a", "s", "d", "arrowleft", "arrowright"].includes(key);
  }

  private readInput() {
    const touch = this.touch.input;
    const combine = (positive: string, negative: string, analog: number) =>
      Phaser.Math.Clamp(Number(this.keys.has(positive)) - Number(this.keys.has(negative)) + analog, -1, 1);
    return {
      forward: combine("w", "s", touch.forward),
      strafe: combine("d", "a", touch.strafe),
      turn: combine("arrowright", "arrowleft", touch.turn),
    };
  }

  private sendInput() {
    if (this.getLocalPlayer()?.inputAck === undefined) this.room?.send("input", this.readInput());
  }

  private getLocalPlayer() {
    return this.room?.state.players.get(this.room.sessionId);
  }

  private fire() {
    const player = this.getLocalPlayer();
    if (!this.room || !player?.alive || this.room.state.gameOver || this.networkTime < this.shotReadyAt) {
      return;
    }
    this.shotReadyAt = this.networkTime + weaponStats(player.weaponType).cooldown;
    // Older servers do not acknowledge shots; keep the pistol usable during rollout.
    if (!this.room.state.weaponPickups) this.shotFlash = 0.09;
    this.room.send("fire", player.inputAck === undefined ? undefined : {
      afterSequence: this.movement.lastSequence,
    });
  }

  private getNearbyPickup() {
    const player = this.getLocalPlayer();
    const pickups = this.room?.state.weaponPickups;
    if (!player?.alive || !pickups) return;
    let nearest: { id: string; weaponType: string } | undefined;
    let nearestDistance = PICKUP_RADIUS;
    for (const [id, pickup] of pickups.entries()) {
      const distance = Math.hypot(player.x - pickup.x, player.y - pickup.y);
      if (distance <= nearestDistance && hasLineOfSight(player, pickup, mapForVersion(this.room?.state.mapVersion))) {
        nearest = { id, weaponType: pickup.weaponType };
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  private isRescueReady() {
    const state = this.room?.state;
    return state?.undeadRemaining === 0 && state.paulDefeated;
  }

  private canRescueHere() {
    const player = this.getLocalPlayer();
    return this.isRescueReady() && player?.alive &&
      Math.hypot(player.x - MEGHAN.x, player.y - MEGHAN.y) <= MEGHAN.rescueRadius &&
      hasLineOfSight(player, MEGHAN, mapForVersion(this.room?.state.mapVersion));
  }

  private interact() {
    if (this.mode !== "playing") return;
    if (this.canRescueHere()) {
      this.room?.send("rescue");
      return;
    }
    const pickup = this.getNearbyPickup();
    if (pickup) this.room?.send("pickup-weapon", { pickupId: pickup.id });
  }

  private renderWorld(camera: Pose, delta: number) {
    const previous = this.renderedScenery;
    if (!previous || previous.x !== camera.x || previous.y !== camera.y || previous.angle !== camera.angle) {
      this.renderScenery(camera);
      this.renderedScenery = { x: camera.x, y: camera.y, angle: camera.angle };
    }
    this.worldGraphics.clear();
    this.drawWeaponPickups(camera);
    this.drawMeghan(camera);
    this.drawZombies(camera, delta);
    this.drawSurvivors(camera, delta);
  }

  private renderScenery(camera: Pose) {
    const graphics = this.scenery;
    const horizon = HORIZON;
    const version = this.room?.state.mapVersion;
    const expanded = version === CITY_LAYOUT_VERSION;
    const map = mapForVersion(version);

    graphics.clear();
    graphics.fillStyle(0x79afd5, 1);
    graphics.fillRect(0, 0, VIEW_WIDTH, horizon);
    for (let band = 0; band < 12; band++) {
      const height = horizon / 12;
      graphics.fillStyle(0xf5dcc1, 0.58 * (band / 12) ** 2);
      graphics.fillRect(0, band * height, VIEW_WIDTH, height + 1);
    }
    drawStreet(graphics, camera, VIEW_WIDTH, VIEW_HEIGHT, FOV, expanded);

    for (let column = 0; column < WALL_COLUMNS; column += 1) {
      const { offset, correction } = WALL_ANGLES[column];
      const rayAngle = camera.angle + offset;
      const { distance, tile, along, hitVertical, cellX, cellY } = raycast(camera.x, camera.y, rayAngle, 45, map);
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
      const top = horizon + groundHeight / 2 - height;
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
      graphics.fillRect(x, top, COLUMN_WIDTH, height);
      graphics.fillStyle(0x274154, 0.26);
      graphics.fillRect(x, top, COLUMN_WIDTH, Math.max(2, height * 0.035));
      if (u < 0.04) graphics.fillRect(x, top, COLUMN_WIDTH, height);
      const gate = expanded ? GATES_BY_TILE.get(cellY * CITY_WIDTH + cellX) : undefined;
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
            graphics.fillRect(x, y, COLUMN_WIDTH, story * 0.47);
            if (Math.abs(u - 0.5) > 0.035) {
              graphics.fillStyle(0xa6cbd5, faceShade);
              graphics.fillRect(x, y + story * 0.05, COLUMN_WIDTH, story * 0.29);
            }
          }
        }
        if (gateFacing && u > 0.03 && u < 0.97) {
          graphics.fillStyle(0xe68b51);
          graphics.fillRect(x, top + height - groundHeight * 0.81, COLUMN_WIDTH, groundHeight * 0.81);
          if (u > 0.08 && u < 0.92) {
            graphics.fillStyle(0x263743);
            graphics.fillRect(x, top + height - groundHeight * 0.73, COLUMN_WIDTH, groundHeight * 0.73);
          }
        }
      }
    }

  }

  private updateMinimap(camera: Pose) {
    const graphics = this.minimapMarkers;
    const scale = MINIMAP_SCALE;
    graphics.clear();
    if (!this.room) return;
    for (const [id, player] of this.room.state.players.entries()) {
      if (id !== this.room.sessionId && player.alive && player.characterIndex >= 0) {
        graphics.fillStyle(0x68d8db).fillCircle(player.x * scale, player.y * scale, 3);
      }
    }
    for (const pickup of this.room.state.weaponPickups.values()) {
      graphics.fillStyle(weaponStats(pickup.weaponType).color)
        .fillRect(pickup.x * scale - 2, pickup.y * scale - 2, 4, 4);
    }
    const boss = this.room.state.zombies.get(PAUL.id);
    if (boss) {
      graphics.fillStyle(0xfb688a).fillCircle(boss.x * scale, boss.y * scale, 3);
    }
    if (this.room.state.undeadRemaining !== undefined) {
      graphics.fillStyle(this.isRescueReady() ? 0xbdf894 : 0x639a71);
      graphics.fillCircle(MEGHAN.x * scale, MEGHAN.y * scale, 3.5);
    }
    graphics.fillStyle(0xffffff).fillCircle(camera.x * scale, camera.y * scale, 3);
    graphics.lineStyle(2, 0xffffff).lineBetween(
      camera.x * scale, camera.y * scale,
      camera.x * scale + 7 * Math.cos(camera.angle),
      camera.y * scale + 7 * Math.sin(camera.angle),
    );
  }

  private drawMeghan(camera: Pose) {
    if (this.room?.state.undeadRemaining === undefined) return;
    const dx = MEGHAN.x - camera.x;
    const dy = MEGHAN.y - camera.y;
    const distance = Math.hypot(dx, dy);
    const angle = shortestAngle(Math.atan2(dy, dx) - camera.angle);
    if (distance < 0.3 || Math.abs(angle) >= FOV / 2) return;
    const x = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
    const column = Math.floor(x / COLUMN_WIDTH);
    if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.08) return;
    const size = Math.min(250, 325 / distance);
    const ground = HORIZON + size * 0.5;
    const shoulder = ground - size * 0.69;
    const width = size * 0.26;
    const g = this.worldGraphics;
    const color = this.isRescueReady() ? 0xbdf894 : 0x639a71;
    g.fillStyle(0x1b382a, 0.4).fillEllipse(x, ground, width * 1.7, size * 0.07);
    g.fillStyle(MEGHAN_PORTRAIT.skin);
    g.fillRect(x - width * 0.39, ground - size * 0.25, size * 0.075, size * 0.24);
    g.fillRect(x + width * 0.1, ground - size * 0.25, size * 0.075, size * 0.24);
    g.fillRect(x - width * 0.77, shoulder, size * 0.06, size * 0.28);
    g.fillRect(x + width * 0.56, shoulder, size * 0.06, size * 0.28);
    g.fillStyle(MEGHAN_PORTRAIT.suit)
      .fillTriangle(x, shoulder, x - width * 0.75, ground - size * 0.19, x + width * 0.75, ground - size * 0.19);
    g.fillStyle(MEGHAN_PORTRAIT.shirt)
      .fillRoundedRect(x - width * 0.54, shoulder, width * 1.08, size * 0.22, size * 0.04);
    this.drawFace(g, x, shoulder - size * 0.14, MEGHAN_PORTRAIT, size / 166);
    const markerY = shoulder - size * 0.43;
    g.fillStyle(color).fillTriangle(x - 6, markerY - 5, x + 6, markerY - 5, x, markerY + 3);
  }

  private drawZombies(camera: Pose, delta: number) {
    if (!this.room) {
      return;
    }
    const horizon = HORIZON;
    const graphics = this.worldGraphics;
    const visible = [...this.room.state.zombies.entries()]
      .map(([id, zombie]) => {
        const pose = smoothPose(this.actorPoses.get(zombie), { x: zombie.x, y: zombie.y, angle: 0 }, delta);
        this.actorPoses.set(zombie, pose);
        const dx = pose.x - camera.x;
        const dy = pose.y - camera.y;
        const distance = Math.hypot(dx, dy);
        const angle = shortestAngle(Math.atan2(dy, dx) - camera.angle);
        return { zombie, boss: id === PAUL.id, distance, angle };
      })
      .filter(
        ({ distance, angle }) =>
          distance > 0.2 && Math.abs(angle) < FOV / 2 + 0.1,
      )
      .sort((first, second) => second.distance - first.distance);

    for (const { zombie, boss, distance, angle } of visible) {
      const screenX = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
      const column = Phaser.Math.Clamp(
        Math.floor(screenX / COLUMN_WIDTH),
        0,
        this.depthBuffer.length - 1,
      );
      if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.12) {
        continue;
      }

      const groundSize = Math.min(300, 350 / distance);
      const size = groundSize * (boss ? 1.32 : 1);
      const top =
        horizon + groundSize * 0.48 - size + Math.sin(performance.now() / 250 + zombie.x) * size * 0.015;
      const bodyWidth = size * 0.34;
      const bodyHeight = size * 0.48;
      const bodyTop = top + size * 0.28;
      const torso = boss ? PAUL_PORTRAIT.suit : zombie.health === 1 ? 0x72845d : 0x4e6c54;

      graphics.fillStyle(0x070b0d, 0.38);
      graphics.fillEllipse(
        screenX,
        horizon + groundSize * 0.48,
        bodyWidth * 1.3,
        size * 0.1,
      );
      graphics.fillStyle(torso, 1);
      graphics.fillRect(
        screenX - bodyWidth / 2,
        bodyTop,
        bodyWidth,
        bodyHeight,
      );
      graphics.fillStyle(boss ? 0x5a233a : 0x35453b, 1);
      graphics.fillRect(
        screenX - bodyWidth * 0.9,
        bodyTop + size * 0.06,
        bodyWidth * 0.35,
        bodyHeight * 0.62,
      );
      graphics.fillRect(
        screenX + bodyWidth * 0.55,
        bodyTop + size * 0.06,
        bodyWidth * 0.35,
        bodyHeight * 0.62,
      );
      graphics.fillStyle(boss ? 0x342c45 : 0x566441, 1);
      graphics.fillRect(
        screenX - bodyWidth * 0.42,
        bodyTop + bodyHeight - size * 0.02,
        bodyWidth * 0.32,
        size * 0.27,
      );
      graphics.fillRect(
        screenX + bodyWidth * 0.1,
        bodyTop + bodyHeight - size * 0.02,
        bodyWidth * 0.32,
        size * 0.27,
      );
      if (boss) {
        this.drawFace(graphics, screenX, top + size * 0.18, PAUL_PORTRAIT, size / 148);
        continue;
      }
      graphics.fillStyle(0x83906a, 1);
      graphics.fillCircle(screenX, top + size * 0.18, size * 0.17);
      graphics.fillStyle(0x401f1d, 1);
      graphics.fillCircle(
        screenX - size * 0.065,
        top + size * 0.17,
        size * 0.022,
      );
      graphics.fillCircle(
        screenX + size * 0.065,
        top + size * 0.17,
        size * 0.022,
      );
      graphics.fillStyle(0x202a23, 1);
      graphics.fillRect(
        screenX - size * 0.07,
        top + size * 0.26,
        size * 0.14,
        size * 0.025,
      );
    }
  }

  private drawSurvivors(camera: Pose, delta: number) {
    if (!this.room) {
      return;
    }
    const horizon = HORIZON;
    const graphics = this.worldGraphics;
    for (const [sessionId, survivor] of this.room.state.players.entries()) {
      if (
        sessionId === this.room.sessionId ||
        survivor.characterIndex < 0 ||
        !survivor.alive
      ) {
        continue;
      }

      const pose = smoothPose(this.actorPoses.get(survivor), survivor, delta);
      this.actorPoses.set(survivor, pose);
      const dx = pose.x - camera.x;
      const dy = pose.y - camera.y;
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

      const character = CHARACTERS[survivor.characterIndex];
      const size = Math.min(230, 260 / distance);
      const top = horizon - size * 0.48;
      const torsoWidth = size * 0.4;
      graphics.fillStyle(0x070b0d, 0.36);
      graphics.fillEllipse(screenX, horizon + size * 0.42, torsoWidth * 1.5, size * 0.1);
      graphics.fillStyle(character.suit, 1);
      graphics.fillRect(
        screenX - torsoWidth / 2,
        top + size * 0.34,
        torsoWidth,
        size * 0.5,
      );
      this.drawFace(graphics, screenX, top + size * 0.19, character, size / 150);
      graphics.fillStyle(character.shirt, 1);
      graphics.fillTriangle(
        screenX - size * 0.1,
        top + size * 0.35,
        screenX + size * 0.1,
        top + size * 0.35,
        screenX,
        top + size * 0.5,
      );
      graphics.fillStyle(0x1a2025, 1);
      graphics.fillTriangle(
        screenX - size * 0.025,
        top + size * 0.36,
        screenX + size * 0.025,
        top + size * 0.36,
        screenX,
        top + size * 0.53,
      );
    }
  }

  private drawWeaponPickups(camera: Pose) {
    const pickups = this.room?.state.weaponPickups;
    if (!pickups) return;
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
      const scale = Math.min(1.3, 1.4 / distance);
      const y = HORIZON + Math.min(150, 190 / distance);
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
    const graphics = this.worldGraphics;
    const color = this.hitFlash > 0 ? 0xff7766 : this.shotFlash > 0 ? 0xf2ac62 : 0xe5eee3;
    graphics.lineStyle(2, color, 0.92);
    graphics.beginPath();
    graphics.moveTo(VIEW_WIDTH / 2 - 9, VIEW_HEIGHT / 2);
    graphics.lineTo(VIEW_WIDTH / 2 - 3, VIEW_HEIGHT / 2);
    graphics.moveTo(VIEW_WIDTH / 2 + 3, VIEW_HEIGHT / 2);
    graphics.lineTo(VIEW_WIDTH / 2 + 9, VIEW_HEIGHT / 2);
    graphics.moveTo(VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 9);
    graphics.lineTo(VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 3);
    graphics.moveTo(VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 3);
    graphics.lineTo(VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 9);
    graphics.strokePath();
    if (this.hitFlash > 0) {
      graphics.lineStyle(2, color, 1);
      graphics.strokeCircle(VIEW_WIDTH / 2, HORIZON, 14);
    }
  }

  private updateHud() {
    const player = this.getLocalPlayer();
    if (!player || !this.room) {
      return;
    }
    const pickup = this.getNearbyPickup();
    const canRescue = this.canRescueHere();
    const campaign = this.room.state.undeadRemaining !== undefined;
    this.resultLabel.setVisible(!player.alive);
    if (!player.alive) this.resultLabel.setText("YOU’RE DOWN");
    this.connectionLabel.setText(
      !player.alive ? "DOWN · YOUR CREW CAN STILL FINISH THE RUN" :
        canRescue ? "PRESS E TO RESCUE MEGHAN" :
        pickup ? `PRESS E TO PICK UP ${pickup.weaponType.toUpperCase()}` :
          "WASD MOVE  ·  ← → TURN  ·  CLICK / SPACE FIRE  ·  E PICK UP",
    );
    const character = CHARACTERS[this.selectedCharacter];
    const boss = this.room.state.zombies.get(PAUL.id);
    const points = player.points ?? 0;
    this.updateBossMeter(boss?.health);
    const objective = !campaign ? "" : this.isRescueReady()
      ? "REACH MEGHAN · GREEN MARKER"
      : `HORDE ${this.room.state.undeadRemaining} LEFT · ${this.room.state.paulDefeated ? "PAUL DEFEATED" : "DEFEAT PAUL"}`;
    this.objectiveLabel.setText(objective).setVisible(campaign);
    if (this.touchLayout.matches) {
      const bossStatus = boss ? ` · ${PAUL.name.toUpperCase()} ${boss.health}/${PAUL.health} HP` : "";
      this.touch.updateCombat(
        `${(player.weaponType ?? "pistol").toUpperCase()} · ${player.health} HP · ${points} PTS${bossStatus}\n${objective}`,
        player.alive, canRescue ? "Rescue Meghan" : pickup ? `Pick up ${pickup.weaponType}` : undefined,
      );
    }
    this.hudLabel.setText(
      `${character.label}    ${(player.weaponType ?? "pistol").toUpperCase()}    ${player.health} HP    ${points} PTS    ${player.kills} CLEARED    CREW ${this.room.state.players.size}/4    ZOMBIES ${this.room.state.zombies.size}`,
    );
  }

  private updateBossMeter(health?: number) {
    if (health === this.lastBossHealth) return;
    this.lastBossHealth = health;
    this.bossLabel.setVisible(health !== undefined);
    this.bossMeter.clear().setVisible(health !== undefined);
    if (health === undefined) return;
    this.bossLabel.setText(`${PAUL.name.toUpperCase()} · BOSS   ${health}/${PAUL.health} HP`);
    const x = VIEW_WIDTH / 2 - 112;
    this.bossMeter.fillStyle(0x352335).fillRoundedRect(x, 73, 224, 10, 5);
    this.bossMeter.fillStyle(0xfb688a).fillRoundedRect(x + 2, 75, 220 * health / PAUL.health, 6, 3);
  }

  private finishGame(won: boolean) {
    this.mode = "finished";
    this.touch.setPhase("finished");
    const kills = this.getLocalPlayer()?.kills ?? 0;
    const points = this.getLocalPlayer()?.points ?? 0;
    this.updateBossMeter();
    this.objectiveLabel.setVisible(false);
    const prompt = this.touchLayout.matches ? "TAP RETRY BELOW" : won ? "PRESS R TO REPLAY" : "PRESS R TO RETRY";
    this.resultLabel
      .setText(
        won
          ? `MEGHAN RESCUED\n${points} POINTS · ${kills} CLEARED\n${prompt}`
          : `YOU WERE OVERRUN\n${points} POINTS · ${kills} CLEARED\n${prompt}`,
      )
      .setVisible(true);
  }

  private async connectToCity() {
    const endpoint =
      import.meta.env.VITE_GAME_SERVER_URL ??
      (import.meta.env.PROD
        ? "https://vibecoding-game-server.fly.dev"
        : "http://localhost:2567");
    const client = new Client(endpoint);

    try {
      // Decode the server's schema so an older backend still works during rollout.
      this.room = await client.joinOrCreate<CityState>("city");
      this.roomStatus = "CITY CONNECTED · CHOOSE AN AVAILABLE SURVIVOR";
      this.connectionLabel?.setText(this.roomStatus);
      this.room.onMessage(
        "character-rejected",
        (message: { reason?: string }) => {
          this.roomStatus = message.reason ?? "That survivor is already taken.";
          this.connectionLabel.setText(this.roomStatus);
          this.refreshCharacterCards();
        },
      );
      this.room.onMessage("start-rejected", (message: string) => {
        this.roomStatus = message;
        this.connectionLabel.setText(this.roomStatus);
        this.refreshCharacterCards();
      });
      this.room.onMessage("shot", ({ hit, weaponType }: { hit: boolean; weaponType?: string }) => {
        this.shotFlash = 0.09;
        if (hit) this.hitFlash = 0.16;
        if (this.mode === "playing") this.weaponAudio.playShot(weaponType ?? this.getLocalPlayer()?.weaponType);
      });
      this.room.onStateChange(() => this.syncRoomState());
      this.room.onLeave(() => {
        this.room = undefined;
        this.mode = "menu";
        this.touch.setPhase("menu");
        this.clearInput();
        this.viewmodel.setVisible(false);
        this.scenery.setVisible(false);
        this.worldGraphics.clear();
        this.minimap.setVisible(false);
        this.connectionLabel.setOrigin(0.5).setX(VIEW_WIDTH / 2).setVisible(true);
        this.menuContainer.setVisible(true);
        this.hudLabel.setVisible(false);
        this.objectiveLabel.setVisible(false);
        this.updateBossMeter();
        this.resultLabel.setVisible(false);
        this.roomStatus = "DISCONNECTED · RELOAD TO REJOIN";
        this.connectionLabel?.setText(this.roomStatus);
        this.refreshCharacterCards();
      });
      this.syncRoomState();
    } catch {
      this.roomStatus = "SERVER UNAVAILABLE · RELOAD TO RETRY";
      this.connectionLabel?.setText(this.roomStatus);
      this.refreshCharacterCards();
    }
  }

  private syncRoomState() {
    if (!this.room?.state?.players) {
      return;
    }
    const player = this.getLocalPlayer();
    if (this.mode === "menu") {
      this.roomStatus = `CITY ROOM · ${this.room.state.players.size}/4 PLAYERS`;
      this.connectionLabel.setText(this.roomStatus);
      this.refreshCharacterCards();
    }

    if (
      this.room.state.started &&
      !this.room.state.gameOver &&
      player &&
      player.characterIndex >= 0 &&
      (this.mode === "menu" || this.mode === "finished")
    ) {
      this.mode = "playing";
      this.touch.setPhase("playing");
      this.networkTime = 0;
      this.shotReadyAt = 0;
      this.shotFlash = 0;
      this.hitFlash = 0;
      this.inputElapsed = 0;
      this.cameraPose = undefined;
      this.movement = new MovementPrediction();
      this.renderedScenery = undefined;
      this.scenery.setVisible(true);
      this.actorPoses = new WeakMap();
      this.viewmodel.setVisible(true);
      this.minimap.setVisible(this.room.state.mapVersion === CITY_LAYOUT_VERSION);
      this.connectionLabel.setOrigin(0, 0.5).setX(26).setVisible(!this.touchLayout.matches);
      this.menuContainer.setVisible(false);
      this.hudLabel.setVisible(true);
      this.resultLabel.setVisible(false);
    }

    if (this.mode === "playing" && player?.inputAck !== undefined && player.alive) {
      this.movement.reconcile(player, mapForVersion(this.room.state.mapVersion));
    }
    if (this.room.state.gameOver && this.mode === "playing") {
      this.finishGame(this.room.state.result === "cleared");
    }
  }
}
