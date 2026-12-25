import {
  Entity,
  type AppBase,
  type Asset,
} from "playcanvas";
import { shouldResumeAudio } from "../audioUnlock";
import { loadAsset } from "../game/assets";

const GAIN = { pistol: 0.78, shotgun: 0.82, rifle: 0.76, smg: 0.62, lightsaber: 0.7 } as const;
const MUTE_KEY = "after-the-sirens:mute";

export class WeaponAudio {
  private muted = false;
  private readonly abort = new AbortController();
  private readonly source: Entity;
  private readonly assets = new Map<string, Asset<"audio">>();

  constructor(private readonly app: AppBase) {
    const button = document.querySelector<HTMLButtonElement>("#sound-toggle")!;
    let saved = false;
    try {
      saved = localStorage.getItem(MUTE_KEY) === "true";
    } catch {
      // Sound still works when browser storage is unavailable.
    }
    const menuAudio = document.querySelector<HTMLButtonElement>("#menu-audio")!;
    const apply = (muted: boolean) => {
      this.muted = muted;
      if (this.app.soundManager) this.app.soundManager.volume = muted ? 0 : 1;
      button.setAttribute("aria-pressed", String(muted));
      button.textContent = muted ? "Sound off" : "Sound on";
      menuAudio.textContent = button.textContent;
      menuAudio.setAttribute("aria-pressed", String(muted));
    };
    const toggle = () => {
      apply(!this.muted);
      try {
        localStorage.setItem(MUTE_KEY, String(this.muted));
      } catch {
        // Keep the preference for this page even when storage is blocked.
      }
    };
    menuAudio.onclick = toggle;
    apply(saved);
    button.hidden = false;
    const { signal } = this.abort;
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      toggle();
    }, { signal });
    button.addEventListener("click", (event) => {
      if (event.detail === 0) toggle();
    }, { signal });
    const resume = () => {
      const context = this.app.soundManager?.context;
      if (context && shouldResumeAudio(context.state)) void this.app.soundManager?.resume();
    };
    for (const event of ["pointerdown", "touchend", "keydown"]) {
      document.addEventListener(event, resume, { capture: true, passive: true, signal });
    }
    this.source = new Entity("weapon-audio");
    this.source.addComponent("sound");
    this.app.root.addChild(this.source);
    void this.load();
  }

  playShot(type?: string) {
    const weapon = type && Object.hasOwn(GAIN, type) ? type as keyof typeof GAIN : "pistol";
    const asset = this.assets.get(weapon);
    if (this.muted || !asset || !this.source.sound) return;
    if (!this.source.sound.slot(weapon)) {
      this.source.sound.addSlot(weapon, { asset: asset.id, volume: GAIN[weapon], overlap: true });
    }
    this.source.sound.play(weapon);
  }

  destroy() {
    this.abort.abort();
  }

  private async load() {
    await Promise.all(Object.keys(GAIN).map(async (weapon) => {
      const asset = await loadAsset(this.app, `${import.meta.env.BASE_URL}audio/guns/${weapon}.mp3`, "audio");
      this.assets.set(weapon, asset);
    }));
  }
}
