import { practiceControls } from "./practice";
import { islandIndex } from "../../shared/worlds";
import { Cutscene } from "./scenes/Cutscene";
import { islandTaunt, islandDefeat, islandIntro, openings, rescue, ending, type Sequence } from "./scenes/story";
import { Gunfire } from "./game/gunfire";
import { InfectedModels } from "./game/infected";
import { encode, decode, storeRun, loadRun, clearRun } from "./checkpoints";
import { buildGuardian } from "./game/guardians";
import { customArm } from "./game/armory";
import { rank, logShot, trackMastery, profile, record, save } from "./profile";
import { el, options as buildOptions } from "./options";
import { perks } from "./kit";
import { MAX_HEALTH, districts, unlockTier, monsterSize, sites, type Difficulty, type Mode } from "./rules";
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
import { eyeHeight, MOVEMENT_STEP } from "../../shared/movement";
import { weaponStats } from "../../shared/weapons";
import { ALLIES, Campaign, guardians, missions } from "./Campaign";
import { CombatHud } from "./scenes/CombatHud";
import { WeaponAudio } from "./scenes/WeaponAudio";
import { shortestAngle, smoothPose } from "./scenes/smoothPose";
import { acceptsMouseCombat, aimDelta, TouchControls } from "./touchControls";
import { createRelay, createBossShot, createPerson, groundedY, loadCharacters, type CharacterId } from "./game/actors";
import { buildCity } from "./game/city";
import { Minimap, missionRoute } from "./game/minimap";
import { loadViewmodels, Viewmodel } from "./game/viewmodel";
import samUrl from "./assets/characters/sam.png";
import "./style.css";

const cfg = profile.settings;
const LOOK_SENSITIVITY = 0.003;
const MAX_PITCH = 0.42;
const MOUSE_PITCH_LIMIT = (85 * Math.PI) / 180;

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
  private mode: "cinema" | "menu" | "playing" | "paused" | "finished" = "menu";
  private film?: Cutscene;
  private lastIslandTaunt = 0;
  private playFilm(scene: Sequence) {
    if (!cfg.cutscenes || (this.campaign.mode !== "Campaign" && !this.campaign.island)) return;
    this.lastCall = "";
    this.mode = "cinema";
    this.stepTime = 0;
    this.clearInput();
    this.resetEffects();
    this.audio.saber(false);
    this.audio.beam(false);
    this.viewmodel.setVisible(false);
    for (const person of this.people.values()) person.enabled = false;
    this.film = new Cutscene(
      scene,
      this.camera,
      extractionVan,
      (id) => createPerson(this.app, id, this.models),
      (id) => (this.infectedModels ??= new InfectedModels(this.app)).create("walker", id),
      (cue) => this.audio.effect(cue),
      (line, radio) => this.audio.speak(line, radio),
      cfg.reduced,
    );
  }

  private endFilm() {
    if (!this.film) return;
    this.audio.stopVoice();
    this.film.close();
    this.film = undefined;
    this.clearInput();
    this.camera.camera!.fov = cfg.fov;
    this.placeCamera(this.campaign.graham);
    this.syncActors(0);
    // The victory and profile were already recorded before the final shot.
    this.mode = this.campaign.finished ? "finished" : "playing";
    if (this.mode === "playing") {
      this.viewmodel.setVisible(true);
      this.drawViewmodel(0);
      this.updateHud();
      if (!this.touchLayout && !document.pointerLockElement) this.freeAim = true;
    }
  }

  private jumpRequested = false;
  private pointerFiring = false;
  private stepTime = 0;
  private saberAge = 1;
  private saberDraw = 0;
  private backhand = false;
  private connected = false;
  private lastCall = "";
  private message = "";
  private messageEnd = 0;
  private badgeUntil = 0;
  private badgeText = "";
  private trackProgress() {
    const earned = trackMastery(this.campaign);
    if (earned.length) {
      this.badgeUntil = this.campaign.clock + 3;
      this.badgeText = "★ " + earned[0] + (earned.length > 1 ? " +" + (earned.length - 1) : "");
    }
  }
  private mapAt = -1;
  private shotFlash = 0;
  private guardianRig?: ReturnType<typeof buildGuardian>;
  private hitFlash = 0;
  private hurtFlash = 0;
  private lastHealth = MAX_HEALTH;
  private readonly fallen = new Map<string, number>();
  private readonly people = new Map<string, Entity>();
  private readonly pickups = new Map<string, Entity>();
  private readonly bossShots: Entity[] = [];
  private readonly stingerShots: Entity[] = [];
  private readonly acidShots: Entity[] = [];
  private infectedModels?: InfectedModels;
  private rigs = new WeakMap<Entity, ReturnType<InfectedModels["create"]>>();
  private readonly zombiePoses = new WeakMap<object, { x: number; y: number; angle: number }>();
  private readonly briefing = document.querySelector<HTMLDialogElement>("#briefing")!;
  private touchLayout = matchMedia("(pointer: coarse)").matches;
  private effects?: Gunfire;
  private collapse = 0;
  private pendingShot?: ReturnType<Campaign["fire"]>;
  private resetEffects() {
    this.collapse = 0;
    this.pendingShot = undefined;
    this.effects?.clear();
  }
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

  private held = new Set<string>();
  private sprint = false;
  private aim = false;
  private captured = false;
  private recoil = 0;
  private saveAt = 0;
  private milestone = "";
  private persist(force = false, chapter = false) {
    const c = this.campaign;
    if (c.playtesting || c.mode !== "Campaign" || c.finished || this.mode === "menu") return;
    const key = [c.wave, c.stage, c.mission?.label, c.offers.length].join("/");
    const changed = this.milestone !== key;
    if (!force && !changed && c.clock < this.saveAt) return;
    this.trackProgress();
    save();
    const ok = storeRun(c, changed || chapter, chapter);
    this.saveAt = c.clock + 5;
    this.milestone = key;
    return ok;
  }
  private openMap() {
    if (this.mode !== "playing" || this.campaign.frozen) return;
    this.pause();
    (el("field-map") as HTMLDetailsElement).open = true;
    el("field-map").scrollIntoView({ block: "start" });
  }
  private pause() {
    if (this.mode !== "playing" || this.campaign.frozen) return;
    this.freeze();
    this.trackProgress();
    save();
    el("perks-list").textContent =
      [...this.campaign.kit.perks].map((id) => perks[id]).join("\n") || "No perks equipped";
    const story = this.campaign.mode === "Campaign";
    (el("field-map") as HTMLDetailsElement).open = false;
    const c = this.campaign;
    this.minimap.draw(c);
    const map = el("atlas") as HTMLCanvasElement;
    const source = el("minimap") as HTMLCanvasElement;
    map.width = source.width;
    map.height = source.height;
    map.getContext("2d")!.drawImage(source, 0, 0);
    const tracker = el("tracker") as HTMLSelectElement;
    tracker.hidden = c.stage === "rescue" || c.stage === "extract";
    tracker.options[3].disabled = !c.job;
    tracker.disabled = c.onJob;
    el("job-description").textContent = c.job
      ? c.job.room + " · " + c.job.label + " / " + c.job.reward + " + 60 pts"
      : "";
    tracker.options[1].disabled = !c.deadDrop;
    tracker.value = c.tracking;
    tracker.onchange = () => {
      c.tracking = tracker.value;
      this.minimap.draw(c);
      map.getContext("2d")!.drawImage(source, 0, 0);
      el("tracking").textContent = c.destination?.label ?? "Clear remaining threats";
    };
    el("tracking").textContent = c.destination?.label ?? "Clear remaining threats";
    el("dispatch-log").textContent = c.dispatch;
    el("clue").textContent = story ? (c.deadDrop?.hint ?? "Hidden case recovered") : "";
    el("map-title").textContent = story
      ? c.district.name +
        " · " +
        (c.mission?.label ??
          (c.stage === "boss"
            ? c.guardian.name
            : c.stage === "horde"
              ? c.left + " left"
              : c.stage === "extract"
                ? "Meet Aiden"
                : "Find Meghan"))
      : "Wave " + c.wave + " · " + c.modifier;
    el("intel").hidden = !story;
    el("intel-log").textContent =
      c.intel.size +
      "/5 reports · " +
      c.secrets.size +
      "/5 cases · " +
      (c.secrets.size + c.intel.size) * 10 +
      "%\n" +
      [...c.intel.values()].join("\n");
    el("retry-save").hidden = c.playtesting || !story || loadRun("retry")?.seed !== c.seed;
    el("restart").textContent = c.playtesting ? "Restart playtest" : story ? "Restart mission" : "Restart";
    el("leave").textContent = story && !c.playtesting ? "Save & return to menu" : "Main menu";
    el("saved").textContent = c.playtesting ? "Playtest · No progress saved" : story
      ? this.persist(true)
        ? "Progress saved on this device"
        : "Save unavailable · browser storage blocked or full"
      : "";
    (el("break") as HTMLDialogElement).showModal();
  }
  private freeze() {
    this.mode = "paused";
    this.campaign.paused = true;
    this.stepTime = 0;
    this.clearInput();
    this.audio.pause(true);
    if (document.pointerLockElement) document.exitPointerLock();
  }
  private resume() {
    this.campaign.paused = false;
    this.mode = "playing";
    this.clearInput();
    this.audio.pause(false);
    void this.captureMouse();
  }

  private readonly orbs: Entity[] = [];
  private shop() {
    this.freeze();
    const c = this.campaign,
      dialog = el("shop") as HTMLDialogElement;
    const close = () => {
      dialog.close();
      c.shopping = false;
      this.resume();
      this.audio.effect("radio");
    };
    dialog.oncancel = (e) => {
      e.preventDefault();
      close();
    };
    el("exit-shop").onclick = close;
    const draw = (message = "") => {
      el("balance").textContent = c.bloodPoints + " BP";
      el("receipt").textContent = message || "Tier " + c.tier + "/3 · Scroll for more ↓";
      el("trade").textContent =
        c.twoSlots && c.graham.weapons.length === 2
          ? "Stores " + c.graham.weaponType.toUpperCase() + " here for free retrieval."
          : "Purchases equip immediately.";
      const list = el("catalog");
      list.replaceChildren();
      const [upgrade, ...weapons] = c.stock;
      if (c.kit.weapons.has("pistol"))
        weapons.push({ id: "pistol", title: "PISTOL", detail: "Starter", locked: "Owned", cost: 0 });
      const gear = c.equipment;
      const groups = [
        ["Weapons", weapons.filter((i) => i.cost && i.locked !== "Owned")],
        ["Owned & stored", weapons.filter((i) => !i.cost || i.locked === "Owned")],
        ["Ammunition", gear.filter((i) => ["refill", "charge"].includes(i.id))],
        ["Armor & medical", gear.filter((i) => ["plates", "trauma"].includes(i.id))],
        ["Attachments", gear.filter((i) => !["refill", "charge", "plates", "trauma"].includes(i.id))],
      ] as const;
      const current = c.graham.weaponType;
      const header = (text: string) => {
        const h = document.createElement("h3");
        h.textContent = text;
        list.append(h);
      };
      header("Equipped · " + current.toUpperCase() + " · " + c.gunCard(current));
      const add = (item: typeof upgrade) => {
        const button = document.createElement("button");
        const title = document.createElement("strong"),
          detail = document.createElement("small"),
          price = document.createElement("span");
        title.textContent = item.title;
        const weapon = weapons.includes(item);
        const carried = weapon && item.locked === "Owned" && item.id !== current;
        if (weapon)
          button.style.borderLeft = "3px solid #" + weaponStats(item.id).color.toString(16).padStart(6, "0");
        detail.textContent =
          item.detail +
          (weapon ? " · " + c.gunCard(item.id) : "") +
          (!item.locked && c.bloodPoints < item.cost
            ? " · Need " + (item.cost - c.bloodPoints) + " BP more"
            : "");
        price.textContent = item.locked || (item.cost ? item.cost + " BP" : "Equip");
        button.append(title, detail, price);
        if (carried) price.textContent = "Equip";
        button.disabled = !carried && (!!item.locked || c.bloodPoints < item.cost);
        button.onclick = () => {
          if (carried) {
            c.kit.select(item.id);
            this.persist(true);
            draw(item.title + " equipped");
            list.scrollTop = 0;
          } else if (c.buy(item.id)) {
            this.audio.cue("reward");
            this.trackProgress();
            this.persist(true);
            draw(item.title + (item.cost ? " · −" + item.cost + " BP" : " equipped"));
            list.scrollTop = 0;
          }
        };
        list.append(button);
      };
      add(upgrade);
      for (const [title, items] of groups)
        if (items.length) {
          header(title);
          items.forEach(add);
        }
    };
    draw();
    dialog.showModal();
    dialog.scrollTop = 0;
    el("catalog").scrollTop = 0;
  }
  private upgrade() {
    this.freeze();
    this.trackProgress();
    save();
    const dialog = el("upgrade") as HTMLDialogElement;
    dialog.oncancel = (e) => e.preventDefault();
    const c = this.campaign,
      story = c.mode === "Campaign";
    const newGear = !c.playtesting && c.wave <= 3 && (!story || c.wave > profile.campaignTier);
    const names = Object.keys(unlockTier)
      .filter((k) => unlockTier[k] === c.wave)
      .join(" · ");
    el("completion").textContent = story
      ? districts[c.wave - 2].name + " cleared · " + c.bloodPoints + " BP"
      : "Wave " + (c.wave - 1) + " cleared";
    el("next-district").textContent = story
      ? "Level " + c.wave + " / " + c.district.name
      : "Wave " + c.wave + " · " + c.modifier;
    const report = story
      ? [
          "Ben: Gate’s open. Doug needs us at the market.",
          "Doug: Bloom dead. Trace them samples back to the docks, let's go.",
          "Crew: Hook’s down! We found a way into Helix.",
          "Meghan: The Mimic is gone. I can cut the backup line.",
        ][c.wave - 2]
      : "";
    el("level-brief").textContent = report ? report + " " + c.district.brief : "Choose an upgrade to continue.";
    if (report) this.audio.speak(report);
    el("level-unlock").textContent = newGear ? "New in the shop · " + names : "";
    if (story && newGear) {
      profile.campaignTier = c.wave;
      save();
    }
    const list = el("offers");
    list.replaceChildren();
    if (c.canEvacuate) {
      const leave = document.createElement("button");
      leave.textContent = "Extract now · +" + (c.wave - 1) * 20 + " pts";
      leave.onclick = () => {
        if (!c.evacuate()) return;
        dialog.close();
        this.audio.pause(false);
        this.finishGame(true);
      };
      list.append(leave);
    }
    for (const p of [...this.campaign.offers, undefined]) {
      const b = document.createElement("button");
      b.textContent = p ? perks[p] : "Continue without upgrade";
      b.onclick = () => {
        this.audio.stopVoice();
        this.campaign.choose(p);
        this.persist(true, true);
        this.audio.setMusic("playing");
        if (story) {
          this.resetEffects();
          setDaylight(c.mapIndex + 1);
          this.recoil = this.hitFlash = this.shotFlash = this.hurtFlash = 0;
          this.lastHealth = c.graham.health;
          this.placeCamera(c.graham);
          this.syncActors(0);
          this.minimap.draw(c);
          this.updateHud();
        }
        dialog.close();
        this.resume();
        if (story) this.playFilm(openings[c.wave - 1]);
      };
      list.append(b);
    }
    dialog.showModal();
  }
  private sprintPressed = 0;
  cycle(direction = 1) {
    if (this.mode === "playing") this.campaign.switchWeapon(direction);
  }
  private setup(openMenu: () => void) {
    el("loading").remove();
    const mode = el("mode") as HTMLSelectElement,
      level = el("level") as HTMLSelectElement;
    const arena = el("arena") as HTMLSelectElement;
    const slots = el("slots") as HTMLSelectElement;
    districts.forEach((d, i) => arena.add(new Option("Arena · " + d.name, String(i))));
    mode.onchange = level.onchange = () => {
      arena.hidden = mode.value !== "Survival";
      level.disabled = slots.disabled = mode.value === "Daily";
      const daily = new Campaign("Daily");
      if (mode.value === "Daily") {
        level.value = "Standard";
        slots.selectedIndex = 0;
      }
      const n = level.selectedIndex;
      el("description").textContent =
        (mode.value === "Campaign"
          ? districts.length + " missions · Blood Shop tier " + profile.campaignTier + "/3"
          : mode.value === "Daily"
            ? "UTC · " + daily.world.name + " · " + daily.modifier
            : "Modifiers change every 3 waves") +
        " · " +
        ["Lighter hits", "Mixed threats", "Less healing"][n];
      el("launch").textContent = "Start " + mode.value.toLowerCase() + " →";
    };
    const dialog = el("break") as HTMLDialogElement;
    const practice = el("practice-mode") as HTMLSelectElement;
    const chapter = el("practice-chapter") as HTMLSelectElement;
    const map = el("practice-map") as HTMLSelectElement;
    const wave = el("practice-wave") as HTMLInputElement;
    wave.max = String(Campaign.maxTestWave);
    districts.forEach((district, i) => {
      chapter.add(new Option((i + 1) + " · " + district.name, String(i + 1)));
      map.add(new Option(district.name, String(i)));
    });
    const boss = el("practice-boss") as HTMLSelectElement;
    const readKit = practiceControls(el("practice-form") as HTMLFormElement);
    guardians.forEach((g,i) => boss.add(new Option(g.name + (i === 1 ? " · Hive" : ""), String(i+1))));
    const showTarget = () => {
      boss.parentElement!.hidden = practice.value !== "Boss";
      chapter.parentElement!.hidden = practice.value !== "Campaign";
      map.parentElement!.hidden = practice.value !== "Survival";
      wave.parentElement!.hidden = wave.disabled = practice.value === "Campaign" || practice.value === "Boss";
    };
    practice.onchange = showTarget;
    document.querySelectorAll(".options").forEach(button => button.addEventListener("click", () => {
      const paused = dialog.open;
      const c = this.campaign;
      practice.value = paused ? (c.island ? "Island" : c.mode) : mode.value;
      map.selectedIndex = paused && !c.island ? c.mapIndex : arena.selectedIndex;
      chapter.selectedIndex = paused && c.mode === "Campaign" ? c.wave - 1 : 0;
      wave.value = String(paused ? c.wave : 1);
      showTarget();
    }));
    (el("practice-form") as HTMLFormElement).onsubmit = event => {
      event.preventDefault();
      const island = practice.value === "Island";
      const fight = practice.value === "Boss";
      const run = Campaign.playtest(
        fight ? "Campaign" : island ? "Survival" : practice.value as Mode,
        fight ? Number(boss.value) : wave.disabled ? Number(chapter.value) : wave.valueAsNumber,
        level.value as Difficulty, island ? islandIndex : map.selectedIndex, slots.selectedIndex === 1, undefined, readKit(fight),
      );
      if (dialog.open && !this.campaign.playtesting) {
        if (this.campaign.mode === "Campaign") {
          if (!this.persist(true) && !confirm("Could not save your campaign. Leave it for a playtest?")) return;
        } else if (!confirm("End this run and start a playtest?")) return;
      }
      (el("options") as HTMLDialogElement).close();
      dialog.close();
      this.briefing.close();
      this.audio.pause(false);
      this.startGame(run);
    };
    el("pause-mute").onclick = () => el("menu-audio").click();
    el("pause").onclick = () => this.pause();
    el("minimap").onclick = () => this.openMap();
    dialog.oncancel = (e) => e.preventDefault();
    el("resume").onclick = () => {
      dialog.close();
      this.resume();
    };
    window.addEventListener("pagehide", () => {
      save();
      this.persist(true);
    });
    document.addEventListener("visibilitychange", () => {
      this.film?.resetClock();
      if (document.hidden) {
        this.persist(true);
        this.pause();
      }
    });
    for (const name of ["leave", "restart", "retry-save"])
      el(name).onclick = () => {
        const story = this.campaign.mode === "Campaign";
        if (this.campaign.playtesting) {
          dialog.close();
          this.audio.pause(false);
          if (name === "leave") openMenu();
          else this.startGame(this.campaign.retryPlaytest());
          return;
        }
        if (story && name === "leave") {
          if (!this.persist(true) && !confirm("Saving failed. Leave without saving?")) return;
        } else if (
          !confirm(
            name === "retry-save" ? "Return to the last checkpoint?" : "Restart and lose current progress?",
          )
        )
          return;
        let restored = story
          ? loadRun(name === "restart" ? `chapter-${this.campaign.wave}` : "retry")
          : undefined;
        if (restored && restored.seed !== this.campaign.seed) restored = undefined;
        if (restored && name === "restart") storeRun(restored, true);
        dialog.close();
        this.audio.pause(false);
        this.mode = "finished";
        if (name === "leave") openMenu();
        else this.startGame(restored, name === "restart" ? this.campaign.wave : 1);
      };
    window.addEventListener("blur", () => this.pause());

    el("reload").onclick = () => {
      if (this.mode === "playing") this.campaign.reload();
    };
    el("shove").onpointerdown = () => {
      if (this.mode === "playing") this.campaign.shove();
    };
    el("aim").onclick = () => {
      if (this.mode === "playing") this.aim = !this.aim;
    };
  }
  start() {
    this.bindInput();
    el("after-credits").ontoggle = () => {
      if (!(el("after-credits") as HTMLDetailsElement).open) return;
      this.audio.speak("Aiden, you said you pulled the van radio. So what’s counting down in the glove box?");
    };
    el("skip-film").onclick = () => this.endFilm();
    window.addEventListener("resize", () => this.clearInput());
    this.app.on("update", (dt: number) => this.update(dt));
    const menu = this.briefing;
    const launch = menu.querySelector<HTMLButtonElement>("#launch")!;
    const home = menu.querySelector<HTMLElement>("#menu-home")!;
    let previous = launch;
    const show = (page: string) => {
      for (const panel of menu.querySelectorAll<HTMLElement>(":scope > div")) {
        panel.hidden = panel.id !== page;
      }
      const focus =
        page === home.id ? previous : menu.querySelector<HTMLButtonElement>("#" + page + " button")!;
      focus.focus({ preventScroll: true });
      menu.scrollTop = 0;
    };
    menu.querySelectorAll<HTMLButtonElement>("[data-page]").forEach((button) => {
      button.onclick = () => {
        this.audio.effect("radio");
        if (!home.hidden) previous = button;
        show(button.dataset.page!);
      };
    });
    menu.oncancel = (event) => {
      event.preventDefault();
      if (home.hidden) show(home.id);
    };
    const begin = (run?: Campaign, chapter = 1) => {
      if (
        !run &&
        (el("mode") as HTMLSelectElement).value === "Campaign" &&
        loadRun() &&
        !confirm("Replace your current campaign save?")
      )
        return;
      menu.close();
      this.startGame(run, chapter);
    };
    launch.onclick = () => begin();
    el("island").onclick = () => begin(this.newIsland());
    const refresh = () => {
      const run = loadRun();
      const resume = el("continue");
      resume.hidden = !run;
      if (run) {
        resume.textContent = "Continue · " + run.district.name + " · " + run.graham.health + " HP";
        resume.onclick = () => begin(run);
      }
      const training = el("training") as HTMLSelectElement;
      training.replaceChildren(new Option("No training", ""));
      for (const [i, [skill, label]] of [
        ["grit", "Grit · damage resistance"],
        ["stride", "Stride · faster sprint"],
        ["loader", "Fast hands · quicker reloads"],
        ["hunter", "Hunter · guardian damage"],
      ].entries()) {
        const option = new Option("Rank " + (i + 2) + " · " + label, skill);
        option.disabled = rank() < i + 2;
        training.add(option);
      }
      training.value = rank() > 1 ? profile.training : "";
      if (training.selectedOptions[0]?.disabled || training.selectedIndex < 0) training.value = "";
      training.onchange = () => {
        profile.training = training.value;
        save();
      };
      el("rank").textContent = "Rank " + rank() + " · Starting skill for fresh campaigns";
      const plus = el("plus");
      plus.hidden = !profile.badges.includes("Rescuer");
      plus.onclick = () => {
        if (loadRun() && !confirm("Replace your campaign save with New Game+?")) return;
        const c = new Campaign(
          "Campaign",
          "Nightmare",
          undefined,
          (el("slots") as HTMLSelectElement).selectedIndex === 1,
          3,
        );
        c.plus = true;
        this.train(c);
        c.bloodPoints = 150;
        menu.close();
        storeRun(c, true, true);
        this.startGame(c, 1, true);
      };
      const list = el("chapters-list");
      list.replaceChildren();
      districts.forEach((d, i) => {
        const row = document.createElement("div");
        const entry = loadRun(`chapter-${i + 1}`);
        const start = (saved?: Campaign) => {
          if (loadRun() && !confirm("Replace your current campaign save with this mission?")) return;
          menu.close();
          (el("mode") as HTMLSelectElement).value = "Campaign";
          if (saved) storeRun(saved, true);
          this.startGame(saved, i + 1, true);
        };
        const fresh = document.createElement("button");
        fresh.textContent = i + 1 + " · " + d.name + " / Fresh";
        fresh.onclick = () => start();
        row.append(fresh);
        if (entry) {
          const replay = document.createElement("button");
          replay.textContent = "Replay · " + entry.bloodPoints + " BP";
          replay.onclick = () => start(entry);
          row.append(replay);
        }
        list.append(row);
      });
    };

    const file = el("load-file") as HTMLInputElement;
    el("upload").onclick = () => file.click();
    el("download").onclick = () => {
      const run = loadRun();
      if (!run) {
        el("transfer").textContent = "No campaign saved yet.";
        return;
      }
      const link = document.createElement("a");
      link.download = "sirens-mission-" + run.wave + ".json";
      link.href = URL.createObjectURL(new Blob([encode(run)], { type: "application/json" }));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    };
    file.onchange = async () => {
      const source = file.files?.[0];
      file.value = "";
      if (!source) return;
      try {
        const run = source.size <= 512000 ? decode(await source.text()) : undefined;
        if (!run) throw Error();
        if (
          !confirm(
            "Load " +
              run.district.name +
              " (" +
              run.difficulty +
              ") and replace the current campaign and retry checkpoint?",
          )
        )
          return;
        if (!storeRun(run, true)) {
          el("transfer").textContent = "Browser storage unavailable.";
          return;
        }
        refresh();
        show(home.id);
      } catch {
        el("transfer").textContent = "Invalid or incompatible save file.";
      }
    };
    const openMenu = () => {
      this.resetEffects();
      this.audio.stopVoice();
      this.mode = "menu";
      showMap(0);
      setDaylight(1);
      extractionVan.enabled = false;
      this.audio.saber(false);
      this.audio.beam(false);
      this.viewmodel.setBeam(false);
      this.saberDraw = 0;
      this.viewmodel.setVisible(false);
      for (const entity of [
        ...this.people.values(),
        ...this.pickups.values(),
        ...this.bossShots,
        ...this.acidShots,
        ...this.stingerShots,
        ...this.orbs,
      ])
        entity.enabled = false;
      this.campaign = new Campaign();
      this.camera.camera!.fov = cfg.fov;
      this.audio.setMusic("menu");
      this.touch.setPhase("menu");
      document.querySelector<HTMLElement>("#hud")!.hidden = true;
      el("mode").dispatchEvent(new Event("change"));
      refresh();
      previous = el("continue").hidden ? launch : (el("continue") as HTMLButtonElement);
      menu.showModal();
      show(home.id);
    };
    document.querySelector<HTMLButtonElement>("#return-menu")!.onclick = openMenu;
    this.setup(openMenu);
    openMenu();
  }

  private train(c: Campaign) {
    const training = el("training") as HTMLSelectElement;
    const skill = training.value;
    if (training.selectedIndex > 0 && rank() <= training.selectedIndex) return;
    if (skill && c.mode === "Campaign") c.kit.perks.add(skill as keyof typeof perks);
  }
  private newIsland() {
    return new Campaign(
      "Survival",
      (el("level") as HTMLSelectElement).value as Difficulty,
      undefined,
      (el("slots") as HTMLSelectElement).value === "2 slots",
      0,
      islandIndex,
    );
  }
  startGame(restored?: Campaign, chapter = 1, replayOpening = false) {
    if (!restored && this.mode === "finished" && this.campaign.playtesting)
      restored = this.campaign.retryPlaytest();
    if (!restored && this.mode === "finished" && this.campaign.island) restored = this.newIsland();
    if (
      !restored &&
      this.mode === "finished" &&
      this.campaign.mode === "Campaign" &&
      this.campaign.stage === "overrun"
    )
      restored = loadRun("retry");
    if (this.film || this.mode === "playing" || this.briefing.open) return;
    setDaylight(1);
    this.fallen.clear();
    this.guardianRig = undefined;
    for (const [id, e] of this.people)
      if (id.startsWith("zombie-") || id === EPSTEIN.id) {
        e.destroy();
        this.people.delete(id);
      }
    this.lastIslandTaunt = 0;
    this.campaign =
      restored ??
      new Campaign(
        (el("mode") as HTMLSelectElement).value as Mode,
        (el("level") as HTMLSelectElement).value as Difficulty,
        undefined,
        (el("slots") as HTMLSelectElement).value === "2 slots",
        profile.campaignTier,
        (el("arena") as HTMLSelectElement).selectedIndex,
      );
    const c = this.campaign;
    if (!restored) this.train(c);
    if (c.playtesting) {
      this.lastIslandTaunt = c.wave - 1;
    } else if (restored) {
      (el("mode") as HTMLSelectElement).value = c.mode;
      (el("level") as HTMLSelectElement).value = c.difficulty;
      (el("slots") as HTMLSelectElement).selectedIndex = c.twoSlots ? 1 : 0;
    } else if (c.mode === "Campaign" && chapter > 1) {
      c.startChapter(chapter);
    }
    this.resetEffects();
    setDaylight(c.mapIndex + 1);
    this.milestone = restored ? [c.wave, c.stage, c.mission?.label, c.offers.length].join("/") : "";
    this.camera.camera!.fov = cfg.fov;
    this.recoil = 0;
    this.freeAim = false;
    this.captured = false;

    this.audio.stopVoice();
    this.mode = "playing";
    void this.captureMouse();
    this.audio.setMusic("playing");
    this.clearInput();
    this.touch.setPhase("playing");
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.stepTime = 0;
    this.lastCall = "";
    this.message = "";
    this.messageEnd = 0;
    this.badgeUntil = 0;
    this.mapAt = -1;
    this.shotFlash = 0;
    this.hitFlash = 0;
    el("damage-number").textContent = "";
    this.hurtFlash = 0;
    this.lastHealth = this.campaign.graham.health;
    this.hurt.hidden = true;
    el("after-credits").hidden = true;
    (el("after-credits") as HTMLDetailsElement).open = false;
    this.hud.start();
    this.updateHud();
    this.minimap.setVisible(true);
    this.viewmodel.setVisible(true);
    this.crosshair.hidden = false;
    this.syncActors(0);
    this.persist(true, !restored);
    if (c.offers.length) this.upgrade();
    else if (c.island && !c.playtesting) this.playFilm(islandIntro);
    else if (!restored || replayOpening) this.playFilm(openings[c.wave - 1]);
    if (!this.film) this.audio.effect("radio");
  }

  jump() {
    if (this.mode === "playing") this.jumpRequested = true;
  }

  fire() {
    if (this.mode !== "playing") return;
    const stage = this.campaign.stage;
    const player = this.campaign.graham;
    const pitch = player.pitch;
    player.pitch += this.recoil;
    const shot = this.campaign.fire();
    player.pitch = pitch;
    if (!shot) return;
    if (!this.campaign.playtesting) logShot(shot);
    if (shot.kill && player.kills === 1) this.trackProgress();
    this.pendingShot = shot;
    if (!cfg.reduced && this.guardianRig && shot.impacts.some((h) => h.boss && h.lethal))
      this.collapse = 0.76;
    this.sprint = false;
    const blade = shot.weaponType === "lightsaber";
    const laser = shot.weaponType === "laser";
    if (blade) {
      this.backhand = this.saberAge < 0.82 && !this.backhand;
      this.saberAge = 0;
      this.connected = shot.hit;
      this.audio.effect("slash", this.backhand ? 1.12 : 0.96);
    }
    this.recoil =
      blade || laser || cfg.reduced
        ? 0
        : Math.min(0.05, this.recoil + (cfg.shake / 100) * (this.campaign.kit.aim ? 0.008 : 0.018));
    this.crosshair.dataset.marker = shot.kill ? "×" : shot.critical ? "!" : "";
    this.shotFlash = blade || laser ? 0 : 0.09;
    if (shot.hit) {
      this.hitFlash = 0.16;
      if (cfg.feedback)
        el("damage-number").textContent =
          (shot.critical ? "◆ " : "") +
          String(+shot.impacts.reduce((total, h) => total + h.damage, 0).toFixed(2));
      if (!laser || shot.kill)
        this.audio.effect(blade ? "strike" : "impact", shot.kill ? 0.8 : shot.critical ? 1.45 : 1);
    }
    if (stage !== this.campaign.stage) {
      const boss = this.campaign.stage === "boss";
      this.audio.setMusic(boss ? "boss" : "playing");
      if (!boss) this.audio.effect("radio");
    }
    if (!blade && !laser) this.audio.playShot(shot.weaponType);
  }

  interact() {
    if (this.mode !== "playing") return;
    const action = this.campaign.interaction;
    if (!action) return;
    const rescuing = this.campaign.stage === "rescue";
    action.perform();
    if (rescuing && this.campaign.stage === "extract") {
      this.persist(true);
      this.audio.setMusic("extract");
      this.playFilm(rescue);
    }
    if (this.campaign.shopping) {
      this.shop();
      return;
    }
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

  private bindInput() {
    const canvas = this.app.graphicsDevice.canvas;

    const abort = new AbortController();
    const { signal } = abort;
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.repeat || this.briefing.open || this.mode === "paused" || e.target instanceof HTMLSelectElement)
          return;
        if (this.film) {
          if (["Space", "Escape", "Enter"].includes(e.code)) {
            e.preventDefault();
            this.endFilm();
          }
          return;
        }
        if (this.mode === "finished" && e.code === "KeyR") {
          this.startGame();
          return;
        }
        if (this.mode !== "playing") return;
        if (e.code === "Escape") {
          e.preventDefault();
          this.pause();
          return;
        }
        if (e.target instanceof HTMLButtonElement && e.code === "Space" && e.target.matches(":focus-visible"))
          return;
        const key = Object.keys(profile.bindings).find((k) => profile.bindings[k] === e.code);
        if (key) {
          e.preventDefault();
          if (key === "Map") return this.openMap();
          this.held.add(key);
          if (key === "Jump") this.jump();
          if (key === "Shove") this.campaign.shove();
          if (key === "Interact") this.interact();
          if (key === "Reload") this.campaign.reload();
          if (key === "Swap") this.cycle();
          if (key === "Sprint") {
            this.sprintPressed = performance.now();
            this.sprint = cfg.toggleSprint ? !this.sprint : true;
          }
          if (key === "Aim") this.aim = cfg.toggleAim ? !this.aim : true;
        }
        if (/^Digit[1-9]$/.test(e.code)) {
          const name = this.campaign.graham.weapons[Number(e.code.slice(-1)) - 1];
          if (name) this.campaign.kit.select(name);
        }
      },
      { signal },
    );
    window.addEventListener(
      "keyup",
      (e) => {
        for (const key of this.held)
          if (profile.bindings[key] === e.code) {
            this.held.delete(key);
            if (key === "Sprint" && !cfg.toggleSprint) {
              this.sprint = false;
              if (e.code === "ShiftLeft" && performance.now() - this.sprintPressed < 180) this.cycle();
            }
            if (key === "Aim" && !cfg.toggleAim) this.aim = false;
          }
      },
      { signal },
    );
    canvas.addEventListener("wheel", (e) => this.cycle(Math.sign(e.deltaY)), { signal });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    document.addEventListener(
      "mousemove",
      (event) => {
        if (this.mode !== "playing" || this.touchLayout) return;
        if (document.pointerLockElement !== canvas && !(this.freeAim && event.target === canvas)) return;
        const player = this.campaign.graham;
        player.angle = shortestAngle(
          player.angle +
            ((event.movementX * LOOK_SENSITIVITY * cfg.sensitivity) / 100) *
              (this.aim ? cfg.zoomSpeed / 100 : 1),
        );
        player.pitch = clamp(
          player.pitch -
            ((event.movementY * LOOK_SENSITIVITY * cfg.sensitivity) / 100) *
              (cfg.invert ? -1 : 1) *
              (this.aim ? cfg.zoomSpeed / 100 : 1),
          -MOUSE_PITCH_LIMIT,
          MOUSE_PITCH_LIMIT,
        );
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        if (this.film && document.pointerLockElement === canvas && event.button === 0) {
          this.endFilm();
          return;
        }
        if (
          this.mode === "playing" &&
          !this.touchLayout &&
          event.pointerType === "mouse" &&
          event.button === 2
        ) {
          this.aim = cfg.toggleAim ? !this.aim : true;
          return;
        }
        if (
          this.mode !== "playing" ||
          event.button !== 0 ||
          !acceptsMouseCombat(this.touchLayout, event.pointerType)
        )
          return;
        if (document.pointerLockElement !== canvas) {
          const wasFree = this.freeAim;
          void this.captureMouse();
          if (!wasFree) return;
        }
        this.pointerFiring = true;
        this.fire();
      },
      { signal },
    );
    document.addEventListener(
      "pointerlockerror",
      () => {
        this.freeAim = true;
      },
      { signal },
    );
    window.addEventListener(
      "pointerup",
      (e) => {
        if (e.button === 2) {
          if (!cfg.toggleAim) this.aim = false;
          return;
        }
        this.pointerFiring = false;
      },
      { signal },
    );
    window.addEventListener(
      "pointercancel",
      () => {
        this.pointerFiring = false;
      },
      { signal },
    );
    document.addEventListener(
      "pointerlockchange",
      () => {
        this.freeAim = false;
        if (!document.pointerLockElement) {
          if (this.captured && !this.touchLayout) this.pause();
          this.captured = false;
          this.clearInput();
        } else if ((this.mode !== "playing" && !this.film) || this.touchLayout) document.exitPointerLock();
        else this.captured = true;
      },
      { signal },
    );
    const setLayout = (touch: boolean) => {
      this.clearInput();
      this.touchLayout = touch;
      document.documentElement.classList.toggle("touch-mode", touch);
      if (touch && document.pointerLockElement) document.exitPointerLock();
      this.hud.setTouchLayout(touch);
    };
    const apply = () => {
      const keyName = (name: string) =>
        profile.bindings[name]
          .replace(/^Key/, "")
          .replace("ShiftLeft", "Shift")
          .replace("ShiftRight", "Right Shift")
          .replace("Arrow", "");
      for (const key of document.querySelectorAll<HTMLElement>("[data-bind]"))
        key.textContent = keyName(key.dataset.bind!);
      el("action-key").textContent = keyName("Interact");
      setLayout(cfg.controls === "Auto" ? this.touchLayout : cfg.controls === "Touch");
      if (!cfg.blood || cfg.reduced) this.resetEffects();
      document.documentElement.classList.toggle("contrast", cfg.highContrast);
      this.audio.mix(cfg);
      const touch = el("touch-ui");
      touch.style.setProperty("--move-size", String(cfg.touchSize / 100));
      touch.style.setProperty("--fire-size", String(cfg.fireSize / 100));
      touch.style.opacity = String(cfg.opacity / 100);
      touch.classList.toggle("southpaw", cfg.leftHand);
      this.crosshair.style.transform = "translate(-50%, -50%) scale(" + cfg.reticle / 100 + ")";
      sun.light!.castShadows = cfg.quality !== "Low";
      sun.light!.shadowResolution = cfg.quality === "High" ? 2048 : 1024;
      this.app.graphicsDevice.maxPixelRatio =
        cfg.quality === "High" ? Math.min(2, devicePixelRatio) : cfg.quality === "Low" ? 0.7 : 1;
      this.app.resizeCanvas();
    };
    buildOptions(apply);
    apply();
    // A touchscreen laptop can report a coarse primary pointer even with a mouse.
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (cfg.controls !== "Auto") return;
        const touch = event.pointerType === "touch";
        if ((!touch && event.pointerType !== "mouse") || touch === this.touchLayout) return;
        setLayout(touch);
        if (
          !touch &&
          this.mode === "playing" &&
          event.target instanceof Element &&
          event.target.closest("#touch-ui")
        ) {
          event.stopPropagation();
          void this.captureMouse();
        }
      },
      { capture: true, signal },
    );
    document.addEventListener(
      "pointermove",
      (event) => {
        if (
          cfg.controls === "Auto" &&
          this.mode === "playing" &&
          this.touchLayout &&
          event.pointerType === "mouse" &&
          (event.movementX || event.movementY)
        )
          setLayout(false);
      },
      { signal },
    );
  }

  private clearInput() {
    this.held.clear();
    this.sprint = this.aim = false;
    this.jumpRequested = false;
    this.pointerFiring = false;
    this.touch.reset();
  }

  swipe(dx: number, dy: number) {
    if (!this.touchLayout || this.mode !== "playing" || this.campaign.frozen) return;
    const p = this.campaign.graham;
    const { yaw, pitch } = aimDelta(
      dx,
      (dy * cfg.vertical) / 100,
      cfg.sensitivity * (this.aim ? cfg.zoomSpeed / 50 : 1),
      this.aim,
      cfg.invert,
    );
    p.angle = shortestAngle(p.angle + yaw);
    p.pitch = clamp(p.pitch + pitch, -MAX_PITCH, MAX_PITCH);
  }
  private readInput() {
    const touch = this.touch.input;

    const combine = (positive: string, negative: string, analog: number) =>
      clamp(Number(this.held.has(positive)) - Number(this.held.has(negative)) + analog, -1, 1);
    return {
      forward: combine("Forward", "Back", touch.forward),
      strafe: combine("Right", "Left", touch.strafe),
      turn: 0,
      sprint: this.sprint || (cfg.touchSprint && touch.sprint),
      aim: this.aim,
      jump: this.jumpRequested,
      thrust: this.held.has("Jump") || this.touch.jumping,
    };
  }

  private update(deltaMs: number) {
    const host = document.querySelector("#game")!;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    if (
      this.app.graphicsDevice.canvas.clientWidth !== width ||
      this.app.graphicsDevice.canvas.clientHeight !== height
    ) {
      this.app.resizeCanvas(width, height);
    }
    this.hud.layout(width, height);
    this.audio.fade(Math.min(0.05, deltaMs));
    if (this.film) {
      if (!this.film.update(this.audio.speaking, this.audio.voiceTime)) this.endFilm();
      return;
    }
    if (this.mode !== "playing") {
      this.placeCamera(this.campaign.graham);
      return;
    }
    const delta = Math.min(deltaMs, 0.05);
    this.shotFlash = Math.max(0, this.shotFlash - delta);
    this.hitFlash = Math.max(0, this.hitFlash - delta);
    if (!this.hitFlash && el("damage-number").textContent) el("damage-number").textContent = "";
    this.hurtFlash = Math.max(0, this.hurtFlash - delta);
    if (cfg.edgeTurn && this.touch.steering) this.swipe(this.touch.steering * delta * 335, 0);
    this.stepTime += delta;
    const enemies = this.campaign.zombies.size;
    while (this.stepTime >= MOVEMENT_STEP) {
      this.campaign.advance(this.readInput(), cfg.autoReload, cfg.autoAmmo);
      this.jumpRequested = false;
      this.stepTime -= MOVEMENT_STEP;
    }
    this.recoil = Math.max(0, this.recoil - delta * 0.16);
    this.camera.camera!.fov = cfg.fov * (this.aim ? 0.77 : 1);
    if (!enemies && this.campaign.zombies.size && this.campaign.stage !== "boss") this.audio.effect("growl");
    if (this.campaign.graham.health < this.lastHealth) {
      this.hurtFlash = cfg.reduced ? 0.09 : 0.32;
      this.audio.effect("impact", 0.65);
    }
    if (this.lastHealth > 25 && this.campaign.graham.health <= 25) this.audio.cue("danger");
    this.lastHealth = this.campaign.graham.health;
    let automatic = false;
    if (this.touchLayout && (cfg.assist || cfg.autoFire) && this.campaign.mode !== "Daily") {
      const deltaAngle = this.campaign.aimTarget();
      if (deltaAngle !== undefined) {
        if (cfg.assist && (this.aim || this.touch.firing))
          this.campaign.graham.angle += deltaAngle * (1 - Math.exp(-delta * 6));
        automatic = cfg.autoFire && Math.abs(deltaAngle) < 0.035 && !this.campaign.kit.reloadTime;
      }
    }
    if (automatic || this.pointerFiring || this.touch.firing) this.fire();
    for (const cue of this.campaign.events.splice(0))
      if (cue !== "reload" || !customArm(this.campaign.graham.weaponType))
        this.audio.cue(
          cue,
          this.campaign.mapIndex,
          this.campaign.kit.sprint,
          cue.endsWith("-wind") || cue.startsWith("siren-") ? Math.sin(this.campaign.threat?.angle ?? 0) : 0,
        );
    this.audio.setMusic(
      this.campaign.stage === "extract"
        ? "extract"
        : this.campaign.stage === "boss"
          ? "boss"
          : this.campaign.sheltered
            ? "shelter"
            : this.campaign.zombies.size >= 5
              ? "horde"
              : "playing",
    );
    this.persist();
    // Keep the defeated guardian in its original scene until the perk screen.
    if (this.collapse > 0 && this.guardianRig && this.campaign.offers.length) {
      this.fall(delta);
      this.drawViewmodel(delta);
      return;
    }
    const cleared = this.campaign.wave - 1;
    if (this.campaign.island && !this.campaign.finished && cleared > this.lastIslandTaunt) {
      this.lastIslandTaunt = cleared;
      const taunt = islandTaunt(cleared);
      if (taunt && cfg.cutscenes) {
        this.playFilm(taunt);
        return;
      }
    }
    if (this.campaign.offers.length) {
      this.upgrade();
      return;
    }
    this.placeCamera(this.campaign.graham);
    this.syncActors(delta);
    this.drawViewmodel(delta);
    if (this.campaign.clock >= this.mapAt) {
      this.minimap.draw(this.campaign);
      this.mapAt = this.campaign.clock + (cfg.quality === "Low" ? 1 / 20 : 1 / 30);
    }
    this.updateHud();
    if (this.lastCall !== this.campaign.dispatch && !this.campaign.finished) {
      this.lastCall = this.campaign.dispatch;
      this.audio.speak(this.lastCall);
    }
    if (this.campaign.finished) this.finishGame(this.campaign.stage === "cleared");
  }

  private placeCamera(player: Campaign["graham"]) {
    const eye = eyeHeight(player);
    this.camera.setPosition(player.x, eye, player.y);
    const pitch = (player.pitch ?? 0) + this.recoil;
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

  private fall(delta: number) {
    this.collapse = Math.max(0, this.collapse - delta);
    const progress = 1 - this.collapse / 0.76;
    const root = this.guardianRig!.root;
    root.setLocalPosition(root.getLocalPosition().x, -1.35 * progress * progress, root.getLocalPosition().z);
    root.rotateLocal(0, 0, delta * progress * 98);
  }
  private syncActors(delta: number) {
    const mapIndex = this.campaign.mapIndex;
    const { stock, marker, stash, terminal } = showMap(mapIndex);
    terminal.enabled = !!this.campaign.job;
    stash.enabled = !!this.campaign.deadDrop;
    const goal = this.campaign.mission;
    marker.enabled = !!goal;
    if (goal) {
      const base = missions[mapIndex];
      marker.setLocalPosition(goal.x - base.x, 0, goal.y - base.y);
    }
    for (const [id, lid] of stock) lid.enabled = !this.campaign.searched.has(id);
    for (const [id, e] of this.people) if (!id.startsWith("zombie-") && id !== EPSTEIN.id) e.enabled = false;
    for (const [id, ally] of Object.entries(this.campaign.allies) as [
      CharacterId,
      (typeof ALLIES)[keyof typeof ALLIES],
    ][]) {
      if (!this.campaign.activeAlly(id)) continue;
      const entity = this.person(id, id);
      this.placePerson(entity, ally.x, ally.y);
    }
    for (const [name, point] of Object.entries(sites)) {
      let marker = this.pickups.get(name);
      if (!marker) {
        marker = createRelay(this.app);
        this.pickups.set(name, marker);
      }
      marker.setPosition(point.x, 0.7, point.y);
      marker.enabled = this.campaign.activeSite(name);
    }
    extractionVan.enabled = this.campaign.stage === "extract";
    if (this.campaign.meghanLocated && this.campaign.level === 5) {
      const extracting = this.campaign.stage === "extract";
      const location = extracting ? { x: ALLIES.aiden.x + 0.9, y: ALLIES.aiden.y } : MEGHAN;
      const meghan = this.person("meghan", "meghan");
      this.placePerson(meghan, location.x, location.y);
    }
    for (const [id, entity] of this.people)
      if ((id.startsWith("zombie-") || id === EPSTEIN.id) && !this.campaign.zombies.has(id)) {
        if (entity === this.guardianRig?.root) {
          if (this.collapse > 0) {
            this.fall(delta);
            continue;
          }
          entity.destroy();
          this.people.delete(id);
          this.guardianRig = undefined;
          continue;
        }
        if (!this.fallen.has(id)) {
          this.fallen.set(id, this.campaign.clock + 1.2);
        }
        this.rigs.get(entity)?.animate(this.campaign.clock);
        if (this.campaign.clock < this.fallen.get(id)!) continue;
        this.fallen.delete(id);
        entity.destroy();
        this.people.delete(id);
      }
    for (const [id, zombie] of this.campaign.zombies) {
      const last = this.zombiePoses.get(zombie);
      const pose = smoothPose(last, { x: zombie.x, y: zombie.y, angle: 0 }, delta);
      this.zombiePoses.set(zombie, pose);
      const boss = id === EPSTEIN.id;
      if (zombie.elite || boss) {
        if (!this.guardianRig) {
          this.guardianRig = buildGuardian(boss ? "boss" : this.campaign.guardian.kind);
          this.app.root.addChild(this.guardianRig.root);
          this.people.set(id, this.guardianRig.root);
        }
        const { root, pose: animate } = this.guardianRig;
        root.enabled = true;
        const shape = monsterSize(zombie.kind!, true);
        root.setLocalScale(shape.width * (zombie.kind === "brute" ? 0.74 : 1.04), shape.height, shape.height);
        root.setPosition(pose.x, 0, pose.y);
        const a = zombie.action;
        if (a) {
          root.lookAt(pose.x + a.dx, 0, pose.y + a.dy);
          root.rotate(0, 180, 0);
        } else this.facePlayer(root);
        animate(
          this.campaign.clock,
          a,
          zombie.health <= this.campaign.guardian.health / 2,
          this.campaign.phase,
        );
        continue;
      }
      const existing = this.people.get(id);
      let rig = existing && this.rigs.get(existing);
      if (!rig) {
        const kind = zombie.kind ?? "walker";
        this.infectedModels ??= new InfectedModels(this.app);
        rig = this.infectedModels.create(
          kind === "dredger" || kind === "mimic" || kind === "boss" ? "walker" : kind,
          id,
        );
        this.people.set(id, rig.root);
        this.rigs.set(rig.root, rig);
      }
      const { root } = rig;
      root.enabled = true;
      root.setPosition(pose.x, 0, pose.y);
      const a = zombie.action;
      const dx = a?.dx ?? this.campaign.graham.x - pose.x,
        dy = a?.dy ?? this.campaign.graham.y - pose.y;
      const yaw = Math.atan2(dx, dy);
      pose.angle =
        last && delta > 0
          ? last.angle + shortestAngle(yaw - last.angle) * (1 - Math.exp(-delta * (a ? 28 : 13)))
          : yaw;
      root.setEulerAngles(0, (pose.angle * 180) / Math.PI, 0);
      rig.animate(
        this.campaign.clock,
        zombie,
        last ? Math.hypot(pose.x - last.x, pose.y - last.y) : 0,
        delta,
        cfg.reduced,
      );
    }
    this.orbs.forEach((e) => (e.enabled = false));
    this.campaign.bloodDrops.forEach((d, i) => {
      const e = (this.orbs[i] ??= createBossShot(this.app, true));
      e.enabled = true;
      e.setLocalScale(0.15, 0.22, 0.15);
      e.setPosition(d.x, 0.65 + 0.09 * Math.sin(5 * (this.campaign.clock - d.born)), d.y);
    });
    let fireCount = 0, stingerCount = 0,
      acidCount = 0;
    for (const shot of [...this.campaign.projectiles, ...this.campaign.pools]) {
      const pool = "until" in shot,
        acid = pool || shot.acid;
      const stinger = !pool && shot.stinger;
      const list = stinger ? this.stingerShots : acid ? this.acidShots : this.bossShots;
      const i = stinger ? stingerCount++ : acid ? acidCount++ : fireCount++;
      const entity = (list[i] ??= createBossShot(this.app, false, !!acid, !!stinger));
      entity.enabled = true;
      if (stinger) {
        entity.setEulerAngles(0, Math.atan2(shot.dx, shot.dy) * 180 / Math.PI, 0);
        entity.setLocalScale(0.15, 0.15, 0.78);
      } else entity.setLocalScale(pool ? 2.3 : 0.42, pool ? 0.06 : 0.42, pool ? 2.3 : 0.42);
      entity.setPosition(shot.x, pool ? 0.06 : shot.height ?? 1.15, shot.y);
    }
    for (let i = fireCount; i < this.bossShots.length; i++) this.bossShots[i].enabled = false;
    for (let i = stingerCount; i < this.stingerShots.length; i++) this.stingerShots[i].enabled = false;
    for (let i = acidCount; i < this.acidShots.length; i++) this.acidShots[i].enabled = false;
  }

  private drawViewmodel(delta: number) {
    const blade = this.campaign.graham.weaponType === "lightsaber";
    this.audio.saber(blade);
    if (blade) {
      this.saberDraw += delta;
      this.saberAge += delta;
      this.recoil = 0;
      this.viewmodel.saber(
        this.saberAge,
        this.saberDraw,
        this.backhand,
        this.connected,
        cfg.reduced,
        this.camera.camera!.aspectRatio,
      );
    } else {
      this.saberDraw = 0;
      this.saberAge = 1;
    }
    this.viewmodel.show(this.campaign.graham.weaponType);
    const beaming = this.campaign.graham.health > 0 && this.campaign.firingLaser;
    this.viewmodel.setBeam(beaming);
    this.audio.beam(beaming);
    const kick = this.campaign.graham.health > 0 ? this.shotFlash / 0.09 : 0;
    const kit = this.campaign.kit;
    const progress = kit.reloadTime ? 1 - kit.reloadTime / kit.duration : 0;
    this.audio.reloadMotion(this.campaign.graham.weaponType, progress);
    const custom = this.viewmodel.animateArm(progress, kick, this.camera.camera!.aspectRatio, cfg.reduced);
    this.viewmodel.kick(custom || blade || cfg.reduced ? 0 : kick);
    if (this.pendingShot) {
      this.effects ??= new Gunfire(this.app);
      this.effects.shoot(this.pendingShot, this.viewmodel.muzzle(), this.camera, cfg.blood, cfg.reduced);
      this.pendingShot = undefined;
    }
    const rain =
      this.campaign.mapIndex === 2 && cfg.quality !== "Low" && !cfg.reduced && !this.campaign.room
        ? cfg.quality === "High"
          ? 220
          : 120
        : 0;
    if (rain) this.effects ??= new Gunfire(this.app);
    if (this.effects && (rain || this.effects.active))
      this.effects.update(
        delta,
        this.camera,
        cfg.reduced,
        this.campaign.graham.weaponType,
        this.viewmodel.muzzle(),
        rain,
        this.campaign.clock,
      );
    this.hurt.hidden = this.hurtFlash <= 0;
    this.hurt.style.opacity = String(Math.min(1, this.hurtFlash / 0.14));
    this.crosshair.classList.toggle("hit", this.hitFlash > 0);
    this.crosshair.hidden = this.campaign.graham.health <= 0;
  }

  private updateHud() {
    const { graham, stage, dispatch, zombies, undeadRemaining } = this.campaign;
    const guardian = this.campaign.guardian;
    const boss = zombies.get(guardian.id);
    const label = this.campaign.interaction?.label;
    const action =
      label === "Talk to Ben"
        ? "Get armor from Ben"
        : label === "Talk to Doug" && graham.health < MAX_HEALTH
          ? "Heal with Doug"
          : label === "Talk to Louis"
            ? "Get flight suit from Louis"
            : label;
    const unlimited = graham.weaponType === "lightsaber" || graham.weaponType === "laser";
    el("reload-help").hidden = unlimited;
    el("swap-help").hidden = graham.weapons.length < 2;
    el("reload").hidden = unlimited;
    const c = this.campaign,
      k = c.kit,
      gun = k.current;
    const ammo =
      graham.weaponType === "laser"
        ? (c.venting ? "COOL " : "HEAT ") + Math.round(c.laserHeat * 100) + "%"
        : Number.isFinite(gun.mag)
          ? gun.mag + "/" + (Number.isFinite(gun.reserve) ? gun.reserve : "∞")
          : "MELEE";
    const warn =
      !gun.mag && gun.reserve && !cfg.autoReload
        ? "EMPTY · " + (this.touchLayout ? "LOAD" : el("reload-help").querySelector("kbd")!.textContent)
        : gun.mag > 0 && gun.mag <= 2 && gun.reserve <= 2
          ? "LOW · " + ammo
          : ammo;
    const info = k.reloadTime ? "RELOAD " + Math.floor((1 - k.reloadTime / k.duration) * 100) + "%" : warn;
    const destination = c.destination;
    const path = missionRoute(c);
    const turn = path?.target ?? destination;
    const bearing = turn ? Math.atan2(turn.y - graham.y, turn.x - graham.x) - graham.angle : 0;
    const waypoint = destination
      ? destination.label +
        " · " +
        (path?.points.length || Math.ceil(Math.hypot(destination.x - graham.x, destination.y - graham.y))) +
        " m"
      : "";
    const threat = c.threat,
      hit = c.damageCue,
      indicator = el("bearing"),
      banner = el("notice");
    indicator.hidden = !threat && !hit;
    indicator.style.transform = "rotate(" + (threat?.angle ?? hit?.angle ?? 0) + "rad)";
    const color = threat?.counter ? "#6affcf" : "#ff614c";
    indicator.style.color = color;
    banner.style.borderBottom = threat ? "2px solid " + color : "";
    banner.style.backgroundImage = threat
      ? "linear-gradient(to right, #9c302e " + threat.progress * 100 + "%, transparent 0)"
      : "";
    const shove = el("shove") as HTMLButtonElement;
    shove.disabled = c.pushWait > 0;
    el("dash-help").hidden = !c.canDash;
    const pushLabel = c.pushWait ? c.pushWait.toFixed(1) + "s" : threat?.counter ? "Parry" : "Shove";
    if (shove.textContent !== pushLabel) shove.textContent = pushLabel;
    if (el("push-label").textContent !== pushLabel) el("push-label").textContent = pushLabel;
    if (this.message !== dispatch) {
      this.message = dispatch;
      this.messageEnd = c.clock + 4;
    }
    const notice = c.sheltered
      ? "BLOOD SHOP · SAFE ZONE"
      : threat
        ? threat.hint === "SHOVE"
          ? (this.touchLayout ? "TAP " : document.querySelector('[data-bind="Shove"]')!.textContent + " ") +
            (threat.counter ? "PARRY!" : "SHOVE")
          : threat.hint
        : hit?.label ||
          c.warning ||
          (c.onJob && c.job && Math.hypot(c.job.x - graham.x, c.job.y - graham.y) <= 1.8
            ? "HOLD " + c.job.room + " · " + Math.ceil(c.job.seconds - c.jobTime) + "s"
            : "") ||
          c.feedbackText ||
          (this.badgeUntil > c.clock ? this.badgeText : "") ||
          (graham.health <= 25 && !c.boost && c.time % 6 === 0 ? "LOW HP · TRAUMA KIT AT $" : "") ||
          waypoint ||
          c.room?.name ||
          (c.defending
            ? "RELAY · Stay close " + Math.ceil(6 - c.relay) + "s"
            : !boss && !profile.tutorial && c.time < 7 && !action
              ? "Earn BP · Shop at the green $"
              : this.freeAim && !this.touchLayout && !boss
                ? "Free aim · Click to capture"
                : "");
    if (!c.playtesting && c.time >= 7 && !profile.tutorial) {
      profile.tutorial = true;
      save();
    }
    if (banner.textContent !== notice) banner.textContent = notice;
    const navigating = !!waypoint && notice === waypoint;
    banner.classList.toggle("navigating", navigating);
    if (navigating) banner.style.setProperty("--heading", bearing + "rad");
    el("aim").classList.toggle("active", this.aim);
    el("aim").setAttribute("aria-pressed", String(this.aim));
    const objective = {
      horde: c.mission
        ? (c.level >= 3
            ? c.mission.label
            : c.level === 1
              ? "Restart breaker"
              : "Hold beacon " + Math.ceil(6 - c.hold) + "s") +
          " · " +
          c.left +
          " left"
        : c.mode === "Campaign"
          ? "Clear the horde · " + c.left + " left"
          : `WAVE ${this.campaign.wave} / ${undeadRemaining} LEFT`,
      boss:
        guardian.id !== EPSTEIN.id
          ? c.level >= 3
            ? guardian.hint
            : c.level === 1
              ? "Sidestep rushes · Jump slams"
              : boss && boss.health <= guardian.health / 2
                ? "Wide volley · Keep moving"
                : "Dodge the acid spray"
          : ["Strafe the salvo", "Jump stingers", "Dodge the hook", "Sidestep the lunge"][c.phase - 1],
      rescue: "RESCUE MEGHAN  /  GREEN MARKER",
      extract: "AIDEN’S VAN" + (c.escapeAt ? " · " + Math.ceil(c.escapeAt - c.clock) + "s" : ""),
      cleared: "EXTRACTED",
      overrun: "GRAHAM IS DOWN",
    }[stage];
    const alive = graham.health > 0;
    if (this.touchLayout) {
      this.touch.updateCombat(alive, action, graham.weapons.length > 1, graham.suited, c.canDash);
    }
    this.hud.render({
      health: graham.health,
      armor: k.armor,
      stamina: Math.round(25 * k.stamina),
      ammo: info + (c.shock ? " · ⚡" + c.shock : "") + (c.boost ? " · BOOST " + c.boost : ""),
      sector: c.playtesting ? "PLAYTEST / " + c.world.name.toUpperCase() :
        c.mode !== "Campaign"
          ? c.mode.toUpperCase() + "  /  " + c.difficulty.toUpperCase()
          : "0" + c.level + "  /  " + c.district.name.toUpperCase(),
      alive,
      bloodPoints: c.bloodPoints,
      weapon: graham.weaponType,
      holstered:
        graham.weapons.length > 1 ? graham.weapons[(graham.equippedSlot + 1) % graham.weapons.length] : "",
      weaponColor: weaponStats(graham.weaponType).color,
      points: graham.points,
      kills: graham.kills,
      objective,
      dispatch: cfg.subtitles && c.clock < this.messageEnd ? dispatch : "",
      boss: boss
        ? `${guardian.name}${guardian.kind === "boss" ?  " " + c.phase + "/4 " + ["WARDEN","BLOOM","DREDGER","MIMIC"][c.phase - 1] : ""}   ·   ${Math.ceil(boss.health)} HP`
        : "",
      bossMax: guardian.health,
      bossRatio: (boss?.health ?? 0) / guardian.health,
      prompt: this.touchLayout ? "" : (action ?? ""),
    });
  }

  private finishGame(won: boolean) {
    if (!this.campaign.playtesting && this.campaign.mode === "Campaign") {
      if (won) clearRun();
      else {
        const retry = loadRun("retry");
        if (retry) storeRun(retry);
      }
    }
    this.audio.stopVoice();
    this.mode = "finished";
    this.resetEffects();
    this.audio.setMusic("finished");
    this.audio.effect(won ? "radio" : "growl", won ? 1.3 : 0.6);
    if (document.pointerLockElement) document.exitPointerLock();
    this.clearInput();
    this.touch.setPhase("finished");
    const { kills, points } = this.campaign.graham;
    const prompt = this.touchLayout ? "TAP RETRY BELOW" : won ? "PRESS R TO REPLAY" : "PRESS R TO RETRY";
    this.audio.saber(false);
    this.audio.beam(false);
    this.viewmodel.setBeam(false);
    this.saberDraw = 0;
    this.viewmodel.setVisible(false);
    this.crosshair.hidden = true;
    this.hud.finish(won, points, kills, prompt);
    if (won && this.campaign.mode === "Campaign") el("after-credits").hidden = false;
    document.querySelector(".hud-result .hud-kicker")!.textContent =
      this.campaign.mode.toUpperCase() + " / DEBRIEF";
    if (this.campaign.mode !== "Campaign")
      document.querySelector("[data-result-title]")!.textContent = "WAVE " + this.campaign.wave + " REACHED";
    document.querySelector("[data-result-details]")!.textContent =
      (won && this.campaign.mode === "Survival"
        ? "Evacuated after wave " + (this.campaign.wave - 1) + "\n"
        : won
          ? "Meghan uploads the evidence as Aiden clears the runway. For once, the radio is quiet.\n"
          : this.campaign.dispatch === "Runway collapsed"
            ? "Runway collapsed · Retry the escape checkpoint.\n"
            : this.campaign.lastHit
              ? "Last hit · " + this.campaign.lastHit + "\n"
              : "") + record(this.campaign);
    if (won) this.playFilm(ending);
    else if (this.campaign.island) this.playFilm(islandDefeat);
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
  nearClip: 0.024,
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
function setDaylight(level: number) {
  const [sky, fog, ambient, light] = [
    ["#8cb3d6", "#9eb8cc", "#9ea3a8", "#fff5e0"],
    ["#ffa973", "#e9b396", "#ab9994", "#ffd192"],
    ["#354458", "#617080", "#9eacba", "#ffcd79"],
    ["#151a2a", "#394152", "#c0d8e6", "#a4eaff"],
    ["#441927", "#764955", "#c4a5ac", "#ff9688"],
    ["#ffa175", "#ffcf98", "#b2a5ac", "#ffdaaa"],
  ][level - 1];
  camera.camera!.clearColor = new Color().fromString(sky);
  app.scene.fog.color = new Color().fromString(fog);
  app.scene.ambientLight = new Color().fromString(ambient);
  sun.light!.color = new Color().fromString(light);
  sun.setEulerAngles(48 - (level - 1) * 8, 32 + 35 * (level - 1), 0);
}

const { showMap, extractionVan } = await buildCity(app);
const models = await loadCharacters(app);
const viewmodels = await loadViewmodels(app);
let game: Game;
const touch = new TouchControls({
  start: () => game.startGame(),
  pickup: () => game.interact(),
  fire: () => game.fire(),
  look: (dx, dy) => game.swipe(dx, dy),
  jump: () => game.jump(),
  switchWeapon: () => game.cycle(),
});
game = new Game(
  app,
  camera,
  models,
  new CombatHud(samUrl),
  new WeaponAudio(app),
  touch,
  new Minimap(),
  new Viewmodel(app, camera, viewmodels),
);
game.start();
