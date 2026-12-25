import {
  AnimComponentSystem,
  AppBase,
  AppOptions,
  AudioHandler,
  CameraComponentSystem,
  Color,
  ContainerHandler,
  createGraphicsDevice,
  DEVICETYPE_WEBGL2,
  DEVICETYPE_WEBGPU,
  Entity,
  FILLMODE_NONE,
  FOG_LINEAR,
  KEY_A,
  KEY_D,
  KEY_E,
  KEY_R,
  KEY_S,
  KEY_SHIFT,
  KEY_SPACE,
  KEY_W,
  Keyboard,
  LightComponentSystem,
  RenderComponentSystem,
  RESOLUTION_AUTO,
  SoundComponentSystem,
  SoundManager,
  TextureHandler,
  type AppBase as PlayCanvasApp,
  type ContainerResource,
} from "playcanvas";
import { MEGHAN } from "../../shared/campaign";
import { EPSTEIN } from "../../shared/enemies";
import { EYE_HEIGHT, jumpHeight, MOVEMENT_STEP } from "../../shared/movement";
import { weaponStats } from "../../shared/weapons";
import { ALLIES, Campaign } from "./Campaign";
import { CombatHud } from "./scenes/CombatHud";
import { WeaponAudio } from "./scenes/WeaponAudio";
import { shortestAngle, smoothPose } from "./scenes/smoothPose";
import { acceptsMouseCombat, TouchControls } from "./touchControls";
import { createBossShot, createPerson, createPickup, createSaberPickup, groundedY, loadCharacters, zombieId, type CharacterId } from "./game/actors";
import { buildCity } from "./game/city";
import { Minimap } from "./game/minimap";
import { loadViewmodels, Viewmodel } from "./game/viewmodel";
import samUrl from "./assets/characters/sam.png";
import "./style.css";

const LOOK_SENSITIVITY = 0.003;
const MAX_PITCH = 0.42;
const MOUSE_PITCH_LIMIT = 85 * Math.PI / 180;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

async function createApp(canvas: HTMLCanvasElement) {
  const device = await createGraphicsDevice(canvas, {
    deviceTypes: [DEVICETYPE_WEBGPU, DEVICETYPE_WEBGL2],
    antialias: true,
  });
  const options = new AppOptions();
  options.graphicsDevice = device;
  options.keyboard = new Keyboard(window);
  options.soundManager = new SoundManager();
  options.componentSystems = [
    RenderComponentSystem,
    CameraComponentSystem,
    LightComponentSystem,
    AnimComponentSystem,
    SoundComponentSystem,
  ];
  options.resourceHandlers = [TextureHandler, ContainerHandler, AudioHandler];
  const app = new AppBase(canvas);
  app.init(options);
  app.setCanvasFillMode(FILLMODE_NONE);
  app.setCanvasResolution(RESOLUTION_AUTO);
  return app;
}

class Game {
  private campaign = new Campaign();
  private mode: "menu" | "playing" | "finished" = "menu";
  private jumpRequested = false;
  private pointerFiring = false;
  private stepTime = 0;
  private shotFlash = 0;
  private hitFlash = 0;
  private hurtFlash = 0;
  private lastHealth = 100;
  private readonly people = new Map<string, Entity>();
  private readonly pickups = new Map<string, Entity>();
  private readonly bossShots: Entity[] = [];
  private readonly zombiePoses = new WeakMap<object, { x: number; y: number; angle: number }>();
  private readonly briefing = document.querySelector<HTMLDialogElement>("#briefing")!;
  private touchLayout = matchMedia("(pointer: coarse)").matches;
  private readonly flash = document.querySelector<HTMLElement>("#muzzle-flash")!;
  private readonly hurt = document.querySelector<HTMLElement>("#hurt-flash")!;
  private readonly crosshair = document.querySelector<HTMLElement>("#crosshair")!;

  constructor(
    private readonly app: PlayCanvasApp,
    private readonly camera: Entity,
    private readonly models: Record<CharacterId, ContainerResource>,
    private readonly hud: CombatHud,
    private readonly audio: WeaponAudio,
    private readonly touch: TouchControls,
    private readonly minimap: Minimap,
    private readonly viewmodel: Viewmodel,
  ) {}

  start() {
    this.bindInput();
    this.app.on("update", (dt: number) => this.update(dt));
    const menu = this.briefing;
    const launch = menu.querySelector<HTMLButtonElement>("#launch")!;
    const home = menu.querySelector<HTMLElement>("#menu-home")!;
    let previous = launch;
    const show = (page: string) => {
      for (const panel of menu.querySelectorAll<HTMLElement>(":scope > div")) {
        panel.hidden = panel.id !== page;
      }
      const focus = page === home.id ? previous : menu.querySelector<HTMLButtonElement>("#" + page + " button")!;
      focus.focus({ preventScroll: true });
      menu.scrollTop = 0;
    };
    menu.querySelectorAll<HTMLButtonElement>("[data-page]").forEach(button => {
      button.onclick = () => {
        this.audio.effect("radio");
        if (!home.hidden) previous = button;
        show(button.dataset.page!);
      };
    });
    menu.oncancel = event => {
      event.preventDefault();
      if (home.hidden) show(home.id);
    };
    launch.onclick = () => {
      menu.close();
      this.startGame();
    };
    const openMenu = () => {
      this.mode = "menu";
      this.audio.setMusic("menu");
      this.touch.setPhase("menu");
      document.querySelector<HTMLElement>("#hud")!.hidden = true;
      previous = launch;
      menu.showModal();
      show(home.id);
    };
    document.querySelector<HTMLButtonElement>("#return-menu")!.onclick = openMenu;
    openMenu();
  }

  startGame() {
    if (this.mode === "playing" || this.briefing.open) return;
    this.campaign = new Campaign();
    this.mode = "playing";
    void this.captureMouse();
    this.audio.setMusic("playing");
    this.audio.effect("radio");
    this.clearInput();
    this.touch.setPhase("playing");
    this.stepTime = 0;
    this.shotFlash = 0;
    this.hitFlash = 0;
    this.hurtFlash = 0;
    this.lastHealth = this.campaign.graham.health;
    this.hurt.hidden = true;
    this.hud.start();
    this.minimap.setVisible(true);
    this.viewmodel.setVisible(true);
    this.crosshair.hidden = false;
    this.syncActors(0);
  }

  jump() {
    if (this.mode === "playing") this.jumpRequested = true;
  }

  fire() {
    if (this.mode !== "playing") return;
    const stage = this.campaign.stage;
    const shot = this.campaign.fire();
    if (!shot) return;
    this.shotFlash = shot.weaponType === "lightsaber" ? 0.12 : 0.09;
    if (shot.hit) {
      this.hitFlash = 0.16;
      this.audio.effect("impact");
    }
    if (stage !== this.campaign.stage) {
      const boss = this.campaign.stage === "boss";
      this.audio.setMusic(boss ? "boss" : "playing");
      this.audio.effect(boss ? "growl" : "radio", boss ? 0.7 : 1);
    }
    this.audio.playShot(shot.weaponType);
  }

  interact() {
    if (this.mode !== "playing") return;
    const action = this.campaign.interaction;
    if (!action) return;
    action.perform();
    this.audio.effect("radio");
  }

  private freeAim = false;

  private async captureMouse() {
    if (this.touchLayout || document.pointerLockElement) return;
    const canvas = this.app.graphicsDevice.canvas as HTMLCanvasElement;
    if (!canvas.requestPointerLock) {
      this.freeAim = true;
      return;
    }
    try {
      await canvas.requestPointerLock();
    } catch {
      this.freeAim = true;
    }
  }

  switchWeapon() {
    if (this.mode === "playing") this.campaign.switchWeapon();
  }

  private bindInput() {
    const canvas = this.app.graphicsDevice.canvas;
    const keyboard = this.app.keyboard!;

    const abort = new AbortController();
    const { signal } = abort;
    keyboard.on("keydown", (event) => {
      if (event.event.key === "Escape") this.freeAim = false;
      if (this.briefing.open) return;
      if (this.mode === "playing" && event.key === KEY_SPACE) {
        if (event.event.target instanceof HTMLButtonElement) return;
        event.event.preventDefault();
        this.jump();
      }
      if (this.mode === "finished" && event.key === KEY_R) this.startGame();
      if (this.mode === "playing" && event.key === KEY_E) this.interact();
      if (this.mode === "playing" && event.key === KEY_SHIFT && !event.event.repeat) this.campaign.switchWeapon();
    });
    document.addEventListener("mousemove", event => {
      if (this.mode !== "playing" || this.touchLayout) return;
      if (document.pointerLockElement !== canvas && !(this.freeAim && event.target === canvas)) return;
      const player = this.campaign.graham;
      player.angle = shortestAngle(player.angle + event.movementX * LOOK_SENSITIVITY);
      player.pitch = clamp(player.pitch - event.movementY * LOOK_SENSITIVITY,
        -MOUSE_PITCH_LIMIT, MOUSE_PITCH_LIMIT);
    }, { signal });
    canvas.addEventListener("pointerdown", event => {
      if (this.mode !== "playing" || event.button !== 0 ||
          !acceptsMouseCombat(this.touchLayout, event.pointerType)) return;
      if (document.pointerLockElement !== canvas) {
        void this.captureMouse();
        if (!this.freeAim) return;
      }
      this.pointerFiring = true;
      this.fire();
    }, { signal });
    document.addEventListener("pointerlockerror", () => {
      this.freeAim = true;
    }, { signal });
    window.addEventListener("pointerup", () => {
      this.pointerFiring = false;
    }, { signal });
    window.addEventListener("pointercancel", () => {
      this.pointerFiring = false;
    }, { signal });
    document.addEventListener("pointerlockchange", () => {
      this.freeAim = false;
      if (!document.pointerLockElement) this.clearInput();
      else if (this.mode !== "playing" || this.touchLayout) document.exitPointerLock();
    }, { signal });
    const setLayout = (touch: boolean) => {
      this.clearInput();
      this.touchLayout = touch;
      document.documentElement.classList.toggle("touch-mode", touch);
      if (touch && document.pointerLockElement) document.exitPointerLock();
      this.hud.setTouchLayout(touch);
    };
    setLayout(this.touchLayout);
    // A touchscreen laptop can report a coarse primary pointer even with a mouse.
    document.addEventListener("pointerdown", event => {
      const touch = event.pointerType === "touch";
      if ((!touch && event.pointerType !== "mouse") || touch === this.touchLayout) return;
      setLayout(touch);
      if (!touch && this.mode === "playing" && event.target instanceof Element &&
          event.target.closest("#touch-ui")) {
        event.stopPropagation();
        void this.captureMouse();
      }
    }, { capture: true, signal });
    document.addEventListener("pointermove", event => {
      if (this.mode === "playing" && this.touchLayout && event.pointerType === "mouse" &&
          (event.movementX || event.movementY)) setLayout(false);
    }, { signal });
  }

  private clearInput() {
    this.jumpRequested = false;
    this.pointerFiring = false;
    this.touch.reset();
  }

  private readInput() {
    const touch = this.touch.input;
    const keyboard = this.app.keyboard!;
    const combine = (positive: number, negative: number, analog: number) =>
      clamp(Number(keyboard.isPressed(positive)) - Number(keyboard.isPressed(negative)) + analog, -1, 1);
    return {
      forward: combine(KEY_W, KEY_S, touch.forward),
      strafe: combine(KEY_D, KEY_A, touch.strafe),
      turn: touch.turn,
      jump: this.jumpRequested,
    };
  }

  private update(deltaMs: number) {
    const host = document.querySelector("#game")!;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    if (this.app.graphicsDevice.canvas.clientWidth !== width || this.app.graphicsDevice.canvas.clientHeight !== height) {
      this.app.resizeCanvas(width, height);
    }
    this.hud.layout(width, height);
    if (this.mode !== "playing") {
      this.placeCamera(this.campaign.graham);
      return;
    }
    const delta = Math.min(deltaMs, 0.05);
    this.shotFlash = Math.max(0, this.shotFlash - delta);
    this.hitFlash = Math.max(0, this.hitFlash - delta);
    this.hurtFlash = Math.max(0, this.hurtFlash - delta);
    this.stepTime += delta;
    const enemies = this.campaign.zombies.size;
    while (this.stepTime >= MOVEMENT_STEP) {
      this.campaign.advance(this.readInput());
      this.jumpRequested = false;
      this.stepTime -= MOVEMENT_STEP;
    }
    if (!enemies && this.campaign.zombies.size) this.audio.effect("growl");
    if (this.campaign.graham.health < this.lastHealth) {
      this.hurtFlash = 0.32;
      this.audio.effect("impact", 0.65);
    }
    this.lastHealth = this.campaign.graham.health;
    if (this.pointerFiring || this.touch.firing) this.fire();
    if (this.touchLayout) {
      const look = this.touch.input.look;
      this.campaign.graham.pitch = clamp((this.campaign.graham.pitch ?? 0) + look * delta * 2.2, -MAX_PITCH, MAX_PITCH);
    }
    this.placeCamera(this.campaign.graham);
    this.syncActors(delta);
    this.drawViewmodel();
    this.minimap.draw(this.campaign);
    this.updateHud();
    if (this.campaign.finished) this.finishGame(this.campaign.stage === "cleared");
  }

  private placeCamera(player: Campaign["graham"]) {
    const eye = EYE_HEIGHT + jumpHeight(player.airTime);
    this.camera.setPosition(player.x, eye, player.y);
    const pitch = player.pitch ?? 0;
    const lookX = player.x + Math.cos(player.angle) * Math.cos(pitch);
    const lookY = eye + Math.sin(pitch);
    const lookZ = player.y + Math.sin(player.angle) * Math.cos(pitch);
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  private person(id: string, texture: CharacterId) {
    let entity = this.people.get(id);
    if (!entity) {
      entity = createPerson(this.app, texture, this.models);
      this.people.set(id, entity);
    }
    entity.enabled = true;
    return entity;
  }

  private placePerson(entity: Entity, x: number, z: number) {
    entity.setPosition(x, groundedY(entity), z);
    this.facePlayer(entity);
  }

  private facePlayer(entity: Entity) {
    entity.lookAt(this.campaign.graham.x, entity.getPosition().y, this.campaign.graham.y);
    entity.rotate(0, 180, 0);
  }

  private syncActors(delta: number) {
    for (const entity of this.people.values()) entity.enabled = false;
    for (const [id, ally] of Object.entries(ALLIES) as [CharacterId, (typeof ALLIES)[keyof typeof ALLIES]][]) {
      const entity = this.person(id, id);
      this.placePerson(entity, ally.x, ally.y);
    }
    if (this.campaign.meghanLocated) {
      const extracting = this.campaign.stage === "extract";
      const location = extracting ? { x: ALLIES.aiden.x + 0.9, y: ALLIES.aiden.y } : MEGHAN;
      const meghan = this.person("meghan", "meghan");
      this.placePerson(meghan, location.x, location.y);
    }
    for (const [id, zombie] of this.campaign.zombies) {
      const pose = smoothPose(this.zombiePoses.get(zombie), { x: zombie.x, y: zombie.y, angle: 0 }, delta);
      this.zombiePoses.set(zombie, pose);
      const boss = id === EPSTEIN.id;
      const entity = this.person(id, boss ? "epstein" : zombieId(id));
      this.placePerson(entity, pose.x, pose.y);
    }
    for (const [id, pickup] of this.campaign.weaponPickups) {
      let entity = this.pickups.get(id);
      if (!entity) {
        if (pickup.weaponType === "lightsaber") {
          entity = createSaberPickup(this.app);
        } else {
          const color = weaponStats(pickup.weaponType).color;
          entity = createPickup(this.app, new Color(
            ((color >> 16) & 255) / 255,
            ((color >> 8) & 255) / 255,
            (color & 255) / 255,
          ));
        }
        this.pickups.set(id, entity);
      }
      entity.enabled = true;
      entity.setPosition(pickup.x, 0.05, pickup.y);
      entity.rotate(0, 40 * delta, 0);
    }
    for (const [id, entity] of this.pickups) {
      if (!this.campaign.weaponPickups.has(id)) entity.enabled = false;
    }
    this.campaign.projectiles.forEach((shot, index) => {
      let entity = this.bossShots[index];
      if (!entity) {
        entity = createBossShot(this.app);
        this.bossShots[index] = entity;
      }
      entity.enabled = true;
      entity.setPosition(shot.x, 1.15, shot.y);
    });
    for (let i = this.campaign.projectiles.length; i < this.bossShots.length; i++) {
      this.bossShots[i].enabled = false;
    }
  }

  private drawViewmodel() {
    this.viewmodel.show(this.campaign.graham.weaponType);
    const kick = this.campaign.graham.health > 0 ? this.shotFlash / 0.09 : 0;
    this.viewmodel.kick(kick);
    this.flash.hidden = this.shotFlash <= 0 || this.campaign.graham.health <= 0 || this.campaign.graham.weaponType === "lightsaber";
    this.hurt.hidden = this.hurtFlash <= 0;
    this.hurt.style.opacity = String(Math.min(1, this.hurtFlash / 0.14));
    this.crosshair.classList.toggle("hit", this.hitFlash > 0);
    this.crosshair.hidden = this.campaign.graham.health <= 0;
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
    if (this.touchLayout) {
      const holsteredWeapon = graham.weapons.find((_, index) => index !== graham.equippedSlot);
      const loadout = holsteredWeapon
        ? `${graham.weaponType.toUpperCase()} / ${holsteredWeapon.toUpperCase()}`
        : graham.weaponType.toUpperCase();
      this.touch.updateCombat(`${loadout} · ${graham.health} HP · ${graham.points} PTS\n${objective}\n${dispatch}`, alive, action, graham.weapons.length > 1);
    }
    const holstered = graham.weapons.find((_, index) => index !== graham.equippedSlot);
    this.hud.render({
      health: graham.health, alive, fighter: "GRAHAM", weapon: graham.weaponType,
      holstered: holstered ?? "",
      weaponColor: weaponStats(graham.weaponType).color, points: graham.points, kills: graham.kills,
      objective, dispatch,
      boss: boss ? `EPSTEIN   /   ${boss.health} HP` : "", bossRatio: (boss?.health ?? 0) / EPSTEIN.health,
      prompt: action && !this.touchLayout
        ? `[ E ]   ${action.toUpperCase()}${graham.weapons.length > 1 ? "    [ SHIFT ]   SWITCH" : ""}`
        : graham.weapons.length > 1 && !this.touchLayout ? "[ SHIFT ]   SWITCH WEAPON" : "",
    });
  }

  private finishGame(won: boolean) {
    this.mode = "finished";
    this.audio.setMusic("finished");
    this.audio.effect(won ? "radio" : "growl", won ? 1.3 : 0.6);
    if (document.pointerLockElement) document.exitPointerLock();
    this.clearInput();
    this.touch.setPhase("finished");
    const { kills, points } = this.campaign.graham;
    const prompt = this.touchLayout ? "TAP RETRY BELOW" : won ? "PRESS R TO REPLAY" : "PRESS R TO RETRY";
    this.viewmodel.setVisible(false);
    this.crosshair.hidden = true;
    this.hud.finish(won, points, kills, prompt);
  }
}

const canvas = document.querySelector<HTMLCanvasElement>("#application")!;
const app = await createApp(canvas);
app.scene.ambientLight = new Color(0.62, 0.64, 0.66);
app.scene.fog.type = FOG_LINEAR;
app.scene.fog.color = new Color(0.62, 0.72, 0.8);
app.scene.fog.start = 28;
app.scene.fog.end = 92;
app.start();

const camera = new Entity("camera");
camera.addComponent("camera", {
  clearColor: new Color(0.55, 0.7, 0.84),
  fov: 68,
  nearClip: 0.08,
  farClip: 140,
});
app.root.addChild(camera);

const sun = new Entity("sun");
sun.addComponent("light", {
  type: "directional",
  color: new Color(1, 0.96, 0.88),
  intensity: 1.15,
  castShadows: true,
  shadowResolution: 1024,
  shadowDistance: 52,
});
sun.setEulerAngles(48, 32, 0);
app.root.addChild(sun);

await buildCity(app);
const models = await loadCharacters(app);
const viewmodels = await loadViewmodels(app);
let game: Game;
const touch = new TouchControls({
  start: () => game.startGame(),
  pickup: () => game.interact(),
  fire: () => game.fire(),
  jump: () => game.jump(),
  switchWeapon: () => game.switchWeapon(),
});
game = new Game(
  app,
  camera,
  models,
  new CombatHud(samUrl),
  new WeaponAudio(app),
  touch,
  new Minimap(),
  new Viewmodel(camera, viewmodels),
);
game.start();
