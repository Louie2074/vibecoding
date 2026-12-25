import Phaser from "phaser";
import { shouldResumeAudio } from "../audioUnlock";

const GAIN = { pistol: 0.42, shotgun: 0.43, rifle: 0.39, smg: 0.24 } as const;
const MUTE_KEY = "after-the-sirens:mute";

export class WeaponAudio {
  static preload(scene: Phaser.Scene) {
    for (const weapon of Object.keys(GAIN)) {
      scene.load.audio(`fire-${weapon}`, `${import.meta.env.BASE_URL}audio/kenney/${weapon}.mp3`, { instances: 8 });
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
    const gestures = new AbortController();
    const { signal } = gestures;
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      toggle();
    }, { signal });
    button.addEventListener("click", (event) => {
      if (event.detail === 0) toggle();
    }, { signal });
    const resume = () => {
      this.unlock();
    };
    for (const event of ["pointerdown", "touchend", "keydown"]) {
      document.addEventListener(event, resume, { capture: true, passive: true, signal });
    }
    scene.events.once("shutdown", () => {
      gestures.abort();
      button.hidden = true;
    });
  }

  playShot(type?: string) {
    const weapon = type && Object.hasOwn(GAIN, type) ? type as keyof typeof GAIN : "pistol";
    const key = `fire-${weapon}`;
    const sound = this.scene.sound;
    if (sound.mute || !this.scene.cache.audio.exists(key)) return;
    if (sound instanceof Phaser.Sound.WebAudioSoundManager) {
      const play = () => {
        if (sound.mute || sound.context.state !== "running") return;
        // An AudioBuffer is reusable, but each shot needs a new voice.
        const source = sound.context.createBufferSource();
        source.buffer = this.scene.cache.audio.get(key);
        const gain = sound.context.createGain();
        gain.gain.value = GAIN[weapon];
        source.connect(gain);
        gain.connect(sound.masterVolumeNode);
        source.onended = () => { source.disconnect(); gain.disconnect(); };
        source.start();
      };
      if (sound.context.state === "running") {
        play();
        return;
      }
      if (!shouldResumeAudio(sound.context.state)) return;
      void sound.context.resume().then(play).catch(() => {});
      return;
    }
    if (!sound.locked) sound.play(key, { volume: GAIN[weapon] });
  }

  private unlock() {
    const sound = this.scene.sound;
    if (sound instanceof Phaser.Sound.WebAudioSoundManager && shouldResumeAudio(sound.context.state)) {
      void sound.context.resume().catch(() => {});
    }
  }
}
