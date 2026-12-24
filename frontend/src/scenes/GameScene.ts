import Phaser from "phaser";
import { Client, type Room } from "@colyseus/sdk";
import { CityState } from "../../../shared/gameState";

const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 540;
const FOV = Math.PI / 2.8;
const MAP = [
  "1111111111111111",
  "1000000000000001",
  "1002200000330001",
  "1002200000330001",
  "1000000000000001",
  "1000001100000001",
  "1000001100000001",
  "1000000000000001",
  "1003300000220001",
  "1003300000220001",
  "1000000000000001",
  "1000000110000001",
  "1000000110000001",
  "1000000000000001",
  "1000000000000001",
  "1111111111111111",
];

type Character = {
  label: string;
  skin: number;
  hair: number;
  beard: boolean;
  shirt: number;
  suit: number;
  backdrop: number;
};

const CHARACTERS: Character[] = [
  {
    label: "CREW 01",
    skin: 0xd99e7b,
    hair: 0x704b36,
    beard: false,
    shirt: 0xf4eee0,
    suit: 0x20252d,
    backdrop: 0x32454b,
  },
  {
    label: "CREW 02",
    skin: 0xc98f70,
    hair: 0x342722,
    beard: true,
    shirt: 0xf4eee0,
    suit: 0x24262b,
    backdrop: 0x4d4141,
  },
  {
    label: "CREW 03",
    skin: 0xe3b18f,
    hair: 0xb68b57,
    beard: false,
    shirt: 0xf5f1e6,
    suit: 0x20252d,
    backdrop: 0x4b4b39,
  },
  {
    label: "CREW 04",
    skin: 0xd5a181,
    hair: 0x292522,
    beard: false,
    shirt: 0xf4eee0,
    suit: 0x20252d,
    backdrop: 0x354451,
  },
];

export class GameScene extends Phaser.Scene {
  private worldGraphics!: Phaser.GameObjects.Graphics;
  private menuContainer!: Phaser.GameObjects.Container;
  private connectionLabel!: Phaser.GameObjects.Text;
  private hudLabel!: Phaser.GameObjects.Text;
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
  private currentWeapon: "pistol" | "smg" | "shotgun" | "rifle" = "pistol";
  private pickupPrompt = "";
  private pickupElapsed = 0;
  private depthBuffer: number[] = [];
  private roomStatus = "Connecting to shared city…";

  constructor() {
    super("game");
  }

  create() {
    this.worldGraphics = this.add.graphics();
    this.drawMenu();

    this.connectionLabel = this.add
      .text(VIEW_WIDTH / 2, 511, this.roomStatus, {
        color: "#a9b6b4",
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        letterSpacing: 1,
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
      })
      .setDepth(10)
      .setVisible(false);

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
      this.keys.add(event.key.toLowerCase());

      if (this.mode === "menu" && event.key === "Enter") {
        this.startGame();
      } else if (
        this.mode === "finished" &&
        event.key.toLowerCase() === "r"
      ) {
        this.startGame();
      } else if (this.mode === "menu" && /^[1-4]$/.test(event.key)) {
        this.selectCharacter(Number(event.key) - 1);
      }
    });

    this.input.keyboard?.on("keyup", (event: KeyboardEvent) => {
      this.keys.delete(event.key.toLowerCase());
    });

    this.input.on("pointerdown", () => {
      if (this.mode === "playing") {
        this.fire();
      }
    });

    void this.connectToCity();
  }

  update(_time: number, deltaMs: number) {
    if (this.mode !== "playing" || !this.room) {
      return;
    }

    const delta = Math.min(deltaMs / 1000, 0.05);
    this.networkTime += delta;
    this.shotFlash = Math.max(0, this.shotFlash - delta);
    this.inputElapsed += deltaMs;
    if (this.inputElapsed >= 50) {
      this.inputElapsed %= 50;
      this.sendInput();
    }
    if (this.keys.has(" ") && this.networkTime >= this.shotReadyAt) {
      this.fire();
    }
    this.pickupElapsed += deltaMs;
    if (this.pickupElapsed >= 150) {
      this.pickupElapsed = 0;
      this.tryPickupNearbyWeapon();
    }
    this.renderWorld();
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
          "W / S MOVE     A / D STRAFE     ← / → TURN     CLICK / SPACE FIRE",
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

    graphics.fillStyle(character.skin, 1);
    graphics.fillCircle(centerX, centerY - r(3), r(22));
    graphics.fillStyle(character.hair, 1);
    graphics.fillEllipse(centerX, centerY - r(16), r(45), r(21));
    graphics.fillStyle(character.skin, 1);
    graphics.fillRect(centerX - r(19), centerY - r(12), r(38), r(14));
    graphics.fillCircle(centerX, centerY - r(2), r(19));
    graphics.fillStyle(character.hair, 1);
    graphics.fillEllipse(centerX, centerY - r(15), r(40), r(16));

    graphics.fillStyle(0x30241e, 1);
    graphics.fillCircle(centerX - r(7), centerY - r(2), r(1.5));
    graphics.fillCircle(centerX + r(7), centerY - r(2), r(1.5));
    graphics.lineStyle(r(1.5), 0x74463b, 1);
    graphics.beginPath();
    graphics.moveTo(centerX - r(5), centerY + r(7));
    graphics.lineTo(centerX + r(5), centerY + r(7));
    graphics.strokePath();

    if (character.beard) {
      graphics.fillStyle(character.hair, 0.9);
      graphics.fillTriangle(
        centerX - r(13),
        centerY + r(7),
        centerX + r(13),
        centerY + r(7),
        centerX,
        centerY + r(23),
      );
    }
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

    this.selectedCardBorders.forEach((border, cardIndex) => {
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
    });

    const canStart = this.selectedCharacter >= 0 && Boolean(room);
    this.startButton.setFillStyle(canStart ? 0xc18a50 : 0x53605d, 1);
    this.startButtonLabel.setText(
      canStart ? "JOIN THE CITY" : room ? "CHOOSE A SURVIVOR" : "CONNECTING…",
    );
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
    this.room.send("start");
  }

  private sendInput() {
    this.room?.send("input", {
      forward: Number(this.keys.has("w")) - Number(this.keys.has("s")),
      strafe: Number(this.keys.has("d")) - Number(this.keys.has("a")),
      turn: Number(this.keys.has("arrowright")) - Number(this.keys.has("arrowleft")),
    });
  }

  private getLocalPlayer() {
    return this.room?.state.players.get(this.room.sessionId);
  }

  private fire() {
    if (!this.room || this.networkTime < this.shotReadyAt) {
      return;
    }
    this.shotReadyAt = this.networkTime + 0.24;
    this.shotFlash = 0.18;
    this.room.send("fire");
  }

  private tryPickupNearbyWeapon() {
    const player = this.getLocalPlayer();
    if (!this.room || !player) return;
    let nearestId: string | undefined;
    let nearestDistance = 1.1;
    for (const [pickupId, pickup] of this.room.state.weaponPickups.entries()) {
      const distance = Math.hypot(player.x - pickup.x, player.y - pickup.y);
      if (distance < nearestDistance) {
        nearestId = pickupId;
        nearestDistance = distance;
      }
    }
    const nextPrompt = nearestId ? `PRESS E TO PICK UP ${nearestId.toUpperCase()}` : "";
    if (!this.keys.has("e")) this.pickupPrompt = nextPrompt;
    if (nearestId && this.keys.has("e")) {
      this.room.send("pickup-weapon", { pickupId: nearestId });
      this.pickupPrompt = "";
      this.keys.delete("e");
    }
  }

  private renderWorld() {
    const player = this.getLocalPlayer();
    if (!player || !this.room) {
      return;
    }
    const graphics = this.worldGraphics;
    const horizon = 246;
    const columns = 320;
    const columnWidth = VIEW_WIDTH / columns;
    this.depthBuffer = new Array(columns).fill(12);

    graphics.clear();
    graphics.fillStyle(0x17232d, 1);
    graphics.fillRect(0, 0, VIEW_WIDTH, horizon);
    graphics.fillStyle(0x252627, 1);
    graphics.fillRect(0, horizon, VIEW_WIDTH, VIEW_HEIGHT - horizon);
    graphics.fillStyle(0x202a2e, 0.8);
    graphics.fillRect(0, horizon - 2, VIEW_WIDTH, 5);

    for (let column = 0; column < columns; column += 1) {
      const rayAngle =
        player.angle + (column / columns - 0.5) * FOV;
      const distance = this.raycastDistance(player.x, player.y, rayAngle);
      const correctedDistance = Math.max(
        0.14,
        distance * Math.cos(rayAngle - player.angle),
      );
      this.depthBuffer[column] = correctedDistance;

      const tile = this.tileAt(
        player.x + Math.cos(rayAngle) * distance,
        player.y + Math.sin(rayAngle) * distance,
      );
      const height = Math.min(
        VIEW_HEIGHT * 1.5,
        (VIEW_HEIGHT * 0.82) / correctedDistance,
      );
      const top = horizon - height / 2;
      const shade = Math.max(0.28, 1 - distance / 12);
      const base =
        tile === "2"
          ? [126, 80, 62]
          : tile === "3"
            ? [88, 108, 93]
            : [89, 104, 111];
      const faceShade = column % 8 < 4 ? 0.82 : 1;
      graphics.fillStyle(
        Phaser.Display.Color.GetColor(
          Math.floor(base[0] * shade * faceShade),
          Math.floor(base[1] * shade * faceShade),
          Math.floor(base[2] * shade * faceShade),
        ),
        1,
      );
      graphics.fillRect(column * columnWidth, top, columnWidth + 1, height);

      if (column % 32 === 0 && height > 70) {
        graphics.fillStyle(0xe7b670, 0.3 * shade);
        graphics.fillRect(
          column * columnWidth + 1,
          top + height * 0.28,
          columnWidth * 3,
          Math.max(2, height * 0.035),
        );
      }
    }

    this.drawZombies(horizon, columnWidth);
    this.drawSurvivors(horizon, columnWidth);
    this.drawWeaponPickups(horizon, columnWidth);
    this.drawWeapon();
    this.drawCrosshair();
  }

  private drawZombies(horizon: number, columnWidth: number) {
    const localPlayer = this.getLocalPlayer();
    if (!this.room || !localPlayer) {
      return;
    }
    const graphics = this.worldGraphics;
    const visible = [...this.room.state.zombies.values()]
      .map((zombie) => {
        const dx = zombie.x - localPlayer.x;
        const dy = zombie.y - localPlayer.y;
        const distance = Math.hypot(dx, dy);
        const angle = this.angleDifference(
          Math.atan2(dy, dx),
          localPlayer.angle,
        );
        return { zombie, distance, angle };
      })
      .filter(
        ({ distance, angle }) =>
          distance > 0.2 && Math.abs(angle) < FOV / 2 + 0.1,
      )
      .sort((first, second) => second.distance - first.distance);

    for (const { zombie, distance, angle } of visible) {
      const screenX = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
      const column = Phaser.Math.Clamp(
        Math.floor(screenX / columnWidth),
        0,
        this.depthBuffer.length - 1,
      );
      if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.12) {
        continue;
      }

      const size = Math.min(300, 350 / distance);
      const top =
        horizon - size * 0.52 + Math.sin(performance.now() / 250 + zombie.x) * size * 0.015;
      const bodyWidth = size * 0.34;
      const bodyHeight = size * 0.48;
      const bodyTop = top + size * 0.28;
      const green = zombie.health === 1 ? 0x72845d : 0x4e6c54;

      graphics.fillStyle(0x070b0d, 0.38);
      graphics.fillEllipse(
        screenX,
        horizon + size * 0.48,
        bodyWidth * 1.3,
        size * 0.1,
      );
      graphics.fillStyle(green, 1);
      graphics.fillRect(
        screenX - bodyWidth / 2,
        bodyTop,
        bodyWidth,
        bodyHeight,
      );
      graphics.fillStyle(0x35453b, 1);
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
      graphics.fillStyle(0x566441, 1);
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

  private drawSurvivors(horizon: number, columnWidth: number) {
    const localPlayer = this.getLocalPlayer();
    if (!this.room || !localPlayer) {
      return;
    }
    const graphics = this.worldGraphics;
    for (const [sessionId, survivor] of this.room.state.players.entries()) {
      if (
        sessionId === this.room.sessionId ||
        survivor.characterIndex < 0 ||
        !survivor.alive
      ) {
        continue;
      }

      const dx = survivor.x - localPlayer.x;
      const dy = survivor.y - localPlayer.y;
      const distance = Math.hypot(dx, dy);
      const angle = this.angleDifference(
        Math.atan2(dy, dx),
        localPlayer.angle,
      );
      if (distance < 0.25 || Math.abs(angle) > FOV / 2 + 0.08) {
        continue;
      }

      const screenX = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
      const column = Phaser.Math.Clamp(
        Math.floor(screenX / columnWidth),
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
      graphics.fillStyle(character.skin, 1);
      graphics.fillCircle(screenX, top + size * 0.2, size * 0.15);
      graphics.fillStyle(character.hair, 1);
      graphics.fillEllipse(screenX, top + size * 0.12, size * 0.31, size * 0.12);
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

  private drawWeaponPickups(horizon: number, columnWidth: number) {
    const player = this.getLocalPlayer();
    if (!player || !this.room) return;
    const graphics = this.worldGraphics;
    const visible = [...this.room.state.weaponPickups.entries()]
      .map(([id, pickup]) => {
        const dx = pickup.x - player.x;
        const dy = pickup.y - player.y;
        return {
          id,
          pickup,
          distance: Math.hypot(dx, dy),
          angle: this.angleDifference(Math.atan2(dy, dx), player.angle),
        };
      })
      .filter(
        ({ angle, distance }) => distance > 0.25 && Math.abs(angle) < FOV / 2,
      )
      .sort((a, b) => b.distance - a.distance);

    for (const { pickup, distance, angle } of visible) {
      const screenX = VIEW_WIDTH / 2 + (angle / FOV) * VIEW_WIDTH;
      const column = Phaser.Math.Clamp(
        Math.floor(screenX / columnWidth),
        0,
        this.depthBuffer.length - 1,
      );
      if (this.depthBuffer[column] < distance * Math.cos(angle) - 0.12) continue;
      const scale = Math.min(1.15, 0.72 / distance);
      const y = horizon + Math.min(150, 190 / distance);
      const colors: Record<string, number> = {
        shotgun: 0xd08b4f,
        rifle: 0x76a2a0,
        smg: 0xd5bd70,
      };
      graphics.fillStyle(0x111619, 0.9);
      graphics.fillRoundedRect(
        screenX - 25 * scale,
        y - 9 * scale,
        50 * scale,
        18 * scale,
        4 * scale,
      );
      graphics.fillStyle(colors[pickup.weaponType] ?? 0xe5eee3, 1);
      graphics.fillRect(screenX - 18 * scale, y - 3 * scale, 36 * scale, 6 * scale);
      graphics.fillStyle(0x1a2023, 1);
      graphics.fillRect(screenX - 7 * scale, y + 2 * scale, 6 * scale, 8 * scale);
    }
  }

  private drawWeapon() {
    const graphics = this.worldGraphics;
    const kick = this.shotFlash > 0 ? 8 : 0;
    if (this.currentWeapon === "shotgun") {
      graphics.fillStyle(0x070b0e, 0.55);
      graphics.fillRect(VIEW_WIDTH / 2 + 26, VIEW_HEIGHT - 112 + kick, 222, 86);
      graphics.fillStyle(0x553d2a, 1);
      graphics.fillRect(VIEW_WIDTH / 2 + 52, VIEW_HEIGHT - 90 + kick, 96, 27);
      graphics.fillStyle(0x333b3e, 1);
      graphics.fillRect(VIEW_WIDTH / 2 + 120, VIEW_HEIGHT - 113 + kick, 130, 25);
      graphics.fillStyle(0x9c927b, 1);
      graphics.fillRect(VIEW_WIDTH / 2 + 217, VIEW_HEIGHT - 108 + kick, 37, 8);
      return;
    }
    if (this.currentWeapon === "rifle") {
      graphics.fillStyle(0x070b0e, 0.55);
      graphics.fillRect(VIEW_WIDTH / 2 + 36, VIEW_HEIGHT - 104 + kick, 222, 76);
      graphics.fillStyle(0x3b4740, 1);
      graphics.fillRect(VIEW_WIDTH / 2 + 53, VIEW_HEIGHT - 91 + kick, 176, 34);
      graphics.fillStyle(0x222c29, 1);
      graphics.fillRect(VIEW_WIDTH / 2 + 99, VIEW_HEIGHT - 113 + kick, 129, 22);
      graphics.fillStyle(0x77847d, 0.9);
      graphics.fillRect(VIEW_WIDTH / 2 + 202, VIEW_HEIGHT - 109 + kick, 39, 8);
      return;
    }
    if (this.currentWeapon === "smg") {
      graphics.fillStyle(0x070b0e, 0.55);
      graphics.fillRect(VIEW_WIDTH / 2 + 49, VIEW_HEIGHT - 98 + kick, 190, 72);
      graphics.fillStyle(0x354147, 1);
      graphics.fillRect(VIEW_WIDTH / 2 + 72, VIEW_HEIGHT - 92 + kick, 156, 42);
      graphics.fillStyle(0x1d262b, 1);
      graphics.fillRect(VIEW_WIDTH / 2 + 125, VIEW_HEIGHT - 111 + kick, 105, 20);
      graphics.fillRect(VIEW_WIDTH / 2 + 144, VIEW_HEIGHT - 53 + kick, 16, 31);
      return;
    }
    graphics.fillStyle(0x070b0e, 0.55);
    graphics.fillRect(VIEW_WIDTH / 2 + 36, VIEW_HEIGHT - 104 + kick, 202, 76);
    graphics.fillStyle(0x3a4549, 1);
    graphics.fillRect(VIEW_WIDTH / 2 + 62, VIEW_HEIGHT - 94 + kick, 170, 45);
    graphics.fillStyle(0x1d262b, 1);
    graphics.fillRect(VIEW_WIDTH / 2 + 112, VIEW_HEIGHT - 112 + kick, 114, 22);
    graphics.fillStyle(0x657170, 0.8);
    graphics.fillRect(VIEW_WIDTH / 2 + 204, VIEW_HEIGHT - 106 + kick, 34, 8);
  }

  private drawCrosshair() {
    const graphics = this.worldGraphics;
    const color = this.shotFlash > 0 ? 0xf2ac62 : 0xe5eee3;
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
  }

  private updateHud() {
    const player = this.getLocalPlayer();
    if (!player || !this.room) {
      return;
    }
    this.currentWeapon =
      player.weaponType === "smg" ||
      player.weaponType === "shotgun" ||
      player.weaponType === "rifle"
        ? player.weaponType
        : "pistol";
    const character = CHARACTERS[this.selectedCharacter];
    this.hudLabel.setText(
      `${character.label}     ${this.currentWeapon.toUpperCase()}     HEALTH ${player.health}     PLAYERS ${this.room.state.players.size}/4     ZOMBIES ${this.room.state.zombies.size}     CLEARED ${player.kills}`,
    );
  }

  private finishGame(won: boolean) {
    this.mode = "finished";
    const kills = this.getLocalPlayer()?.kills ?? 0;
    this.resultLabel
      .setText(
        won
          ? `BLOCK SECURED\n${kills} ZOMBIES CLEARED\nPRESS R TO REPLAY`
          : `YOU WERE OVERRUN\n${kills} ZOMBIES CLEARED\nPRESS R TO RETRY`,
      )
      .setVisible(true);
  }

  private isSolid(x: number, y: number) {
    return this.tileAt(x, y) !== "0";
  }

  private tileAt(x: number, y: number) {
    const mapY = Math.floor(y);
    const mapX = Math.floor(x);
    if (
      mapY < 0 ||
      mapY >= MAP.length ||
      mapX < 0 ||
      mapX >= MAP[0].length
    ) {
      return "1";
    }
    return MAP[mapY][mapX];
  }

  private raycastDistance(x: number, y: number, angle: number) {
    const step = 0.035;
    for (let distance = step; distance < 14; distance += step) {
      if (
        this.isSolid(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance,
        )
      ) {
        return distance;
      }
    }
    return 14;
  }

  private angleDifference(first: number, second: number) {
    let difference = first - second;
    while (difference > Math.PI) difference -= Math.PI * 2;
    while (difference < -Math.PI) difference += Math.PI * 2;
    return difference;
  }

  private async connectToCity() {
    const endpoint =
      import.meta.env.VITE_GAME_SERVER_URL ??
      (import.meta.env.PROD
        ? "https://vibecoding-game-server.fly.dev"
        : "http://localhost:2567");
    const client = new Client(endpoint);

    try {
      this.room = await client.joinOrCreate<CityState>("city", {}, CityState);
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
      });
      this.room.onStateChange(() => this.syncRoomState());
      this.room.onLeave(() => {
        this.room = undefined;
        this.mode = "menu";
        this.menuContainer.setVisible(true);
        this.hudLabel.setVisible(false);
        this.roomStatus = "DISCONNECTED · RELOAD TO REJOIN";
        this.connectionLabel?.setText(this.roomStatus);
      });
      this.syncRoomState();
    } catch {
      this.roomStatus = "SERVER UNAVAILABLE · RELOAD TO RETRY";
      this.connectionLabel?.setText(this.roomStatus);
      this.refreshCharacterCards();
    }
  }

  private syncRoomState() {
    if (!this.room) {
      return;
    }
    const player = this.getLocalPlayer();
    this.refreshCharacterCards();
    this.roomStatus = `CITY ROOM · ${this.room.state.players.size}/4 PLAYERS`;
    this.connectionLabel.setText(this.roomStatus);

    if (
      this.room.state.started &&
      player &&
      player.characterIndex >= 0 &&
      (this.mode === "menu" || this.mode === "finished")
    ) {
      this.mode = "playing";
      this.networkTime = 0;
      this.inputElapsed = 0;
      this.menuContainer.setVisible(false);
      this.hudLabel.setVisible(true);
      this.resultLabel.setVisible(false);
    }

    if (this.mode === "playing") {
      this.connectionLabel?.setText(
        `CITY ROOM · ${this.room.state.players.size}/4 PLAYERS${this.pickupPrompt ? ` · ${this.pickupPrompt}` : ""}`,
      );
    }
    if (this.room.state.gameOver && this.mode === "playing") {
      this.finishGame(this.room.state.result === "cleared");
    }
  }
}
