import { islandPortrait } from "./islandPortrait";
import { Color, Entity } from "playcanvas";
import { groundedY, type CharacterId } from "../game/actors";
import type { InfectedModels } from "../game/infected";
import { duration, frame, type Sequence, type Shot } from "./story";

const element = (id: string) => document.getElementById(id)!;

export class Cutscene {
  private readonly fill = new Entity("portrait light");
  private elapsed = 0;
  private shotStart = 0;
  private duet = false;

  private animateIsland(voiceTime?: number) {
    if (!this.portrait) return;
    const t = voiceTime ?? this.elapsed - this.shotStart;
    if (this.scene.defeat) {
      // The loss clip starts exactly at the shared laugh in the original recording.
      this.portrait.update(4.88 + t, true);
      return;
    }
    const reply = this.current === this.scene.shots[1];
    this.portrait.update(t, reply, this.current?.jaw);
    if (reply && t >= 4.88 && !this.duet) {
      this.duet = true;
      element("film-speaker").textContent = "Paul & Jeffrey · fictional scene";
      element("film-line").textContent = "[Both laugh]";
    }
  }
  private portrait?: ReturnType<typeof islandPortrait>;
  private hold = 0;
  private lastFrame = performance.now();
  private pulsed = false;
  private current?: Shot;
  private crowd: ReturnType<InfectedModels["create"]>[] = [];
  private cast: Entity[] = [];
  private readonly parked;
  private readonly visible;
  private readonly overlay = element("cinema");
  private readonly progress = element("film-progress");

  constructor(
    private readonly scene: Sequence,
    private readonly camera: Entity,
    private readonly van: Entity,
    private readonly actor: (id: CharacterId) => Entity,
    private readonly walker: (id: string) => ReturnType<InfectedModels["create"]>,
    private readonly cue: (name: "radio" | "growl") => void,
    private readonly speak: (line: string, radio: boolean) => void,
    private readonly reduced: boolean,
  ) {
    this.fill.addComponent("light", {
      type: "directional",
      affectSpecularity: false,
      intensity: 0.42,
      color: new Color(1, 0.89, 0.77),
      castShadows: false,
    });
    camera.addChild(this.fill);
    this.fill.setLocalEulerAngles(68, 22, 0);
    this.parked = van.getPosition().clone();
    this.visible = van.enabled;
    element("film-chapter").textContent =
      scene.chapter === 0 ? "BONUS · FICTION" : "0" + scene.chapter + " / 05";
    element("film-title").textContent = scene.title;
    element("game-shell").classList.add("screening");
    this.overlay.classList.toggle("island-scene", scene.chapter === 0);
    if (scene.chapter === 0) this.portrait = islandPortrait(this.overlay, this.reduced);
    this.overlay.hidden = false;
    this.update();
  }

  resetClock() {
    this.lastFrame = performance.now();
  }

  update(speaking = false, voiceTime?: number) {
    // PlayCanvas clamps simulation steps to 100 ms. Time captions separately on slow GPUs.
    const now = performance.now();
    const seconds = Math.min(0.75, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!document.hidden) this.elapsed += seconds;
    const aspect = this.overlay.clientWidth / Math.max(1, this.overlay.clientHeight);
    const pose = frame(this.scene, this.elapsed, this.reduced, aspect);
    // Let a slightly late recording finish without blocking on unavailable audio.
    if (speaking && pose?.shot !== this.current && this.hold < 1.5 && !document.hidden) {
      this.animateIsland(voiceTime);
      this.elapsed -= seconds;
      this.hold += seconds;
      return true;
    }
    if (!pose) return false;
    const { shot, position, drive } = pose;
    if (shot !== this.current) {
      if (this.current) this.shotStart += duration(this.current);
      voiceTime = 0;
      for (const actor of this.cast) actor.destroy();
      this.cast = (shot.cast ?? []).map(([id, x, z, tx, tz]) => {
        const actor = this.actor(id);
        const y = groundedY(actor);
        actor.setPosition(x, y, z);
        actor.lookAt(tx, y, tz);
        actor.rotate(0, 180, 0);
        return actor;
      });
      this.crowd =
        shot.infected?.map(([x, z], i) => {
          const walker = this.walker("opening-" + i);
          walker.root.setPosition(x, 0, z);
          this.cast.push(walker.root);
          return walker;
        }) ?? [];
      this.fill.enabled = !!shot.cast;
      element("film-speaker").textContent = shot.speaker;
      element("film-line").textContent = shot.line;
      this.speak(shot.line, !!shot.radio);
      if (shot.radio) this.cue("radio");
      this.hold = 0;
      this.current = shot;
    }
    this.animateIsland(voiceTime);
    // The entire street responds to one pulse, independent of live combat and its RNG.
    if (shot.infected) {
      const turn = pose.turn * pose.turn * (3 - 2 * pose.turn);
      for (const [i, walker] of this.crowd.entries()) {
        const [x, z, yaw] = shot.infected[i];
        const target = (Math.atan2(position[0] - x, position[2] - z) * 180) / Math.PI;
        walker.root.setEulerAngles(0, yaw + turn * (((target - yaw + 540) % 360) - 180), 0);
        walker.animate(this.elapsed, { health: 1 }, 0, seconds, this.reduced);
      }
      if (turn > 0 && !this.pulsed) {
        this.cue("growl");
        this.pulsed = true;
      }
    }
    this.van.enabled = !!shot.van;
    this.van.setPosition(this.parked.x + drive, this.parked.y, this.parked.z);
    this.camera.camera!.fov = shot.fov + Math.max(0, 1 - aspect) * 43;
    this.camera.setPosition(...position);
    this.camera.lookAt(...shot.focus);
    this.progress.style.transform = "scaleX(" + pose.progress + ")";
    this.overlay.style.setProperty("--fade", String(pose.fade));
    return true;
  }

  close() {
    this.portrait?.remove();
    this.fill.destroy();
    for (const actor of this.cast) actor.destroy();
    this.van.enabled = this.visible;
    this.van.setPosition(this.parked);
    this.overlay.hidden = true;
    element("game-shell").classList.remove("screening");
  }
}
