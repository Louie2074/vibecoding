import type Phaser from "phaser";

const GAIN = { pistol: 0.42, shotgun: 0.43, rifle: 0.39, smg: 0.24 } as const;
const MUTE_KEY = "after-the-sirens:mute";

export class WeaponAudio {
  static preload(scene: Phaser.Scene) {
    for (const weapon of Object.keys(GAIN)) {
      scene.load.audio(`fire-${weapon}`, `${import.meta.env.BASE_URL}audio/kenney/${weapon}.mp3`);
    }
  }

  constructor(private readonly scene: Phaser.Scene) {
    const button = document.querySelector<HTMLButtonElement>("#sound-toggle")!;
    let saved = false;
    try {
      saved = localStorage.getItem(MUTE_KEY) === "true";
    } catch {
      // Sound still works when browser storage is unavailable.
    }
    const apply = (muted: boolean) => {
      scene.sound.setMute(muted);
      button.setAttribute("aria-pressed", String(muted));
      button.textContent = muted ? "Sound off" : "Sound on";
    };
    const toggle = () => {
      const muted = !scene.sound.mute;
      apply(muted);
      try {
        localStorage.setItem(MUTE_KEY, String(muted));
      } catch {
        // Keep the preference for this page even when storage is blocked.
      }
    };
    apply(saved);
    button.hidden = false;
    button.addEventListener("click", toggle);
    scene.events.once("shutdown", () => {
      button.removeEventListener("click", toggle);
      button.hidden = true;
    });
  }

  playShot(type?: string) {
    const weapon = type && Object.hasOwn(GAIN, type) ? type as keyof typeof GAIN : "pistol";
    const key = `fire-${weapon}`;
    if (!this.scene.sound.locked && !this.scene.sound.mute && this.scene.cache.audio.exists(key)) {
      this.scene.sound.play(key, { volume: GAIN[weapon] });
    }
  }
}
