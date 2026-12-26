import { dialogueClips } from "./voiceLines";
import { guardianSound } from "./guardianSounds";
import { customArm, type ArmId } from "../game/armory";
import { synthesize, reloadStage } from "./armSounds";
import { Entity, type AppBase, type Asset } from "playcanvas";
import { shouldResumeAudio } from "../audioUnlock";
import { loadAsset } from "../game/assets";

const GAIN = { pistol: 0.78, shotgun: 0.82, rifle: 0.76, smg: 0.62 } as const;
const EFFECTS = {
  ignite: 0.61,
  slash: 0.64,
  strike: 0.69,
  hum: 0.115,
  laser: 0.42,
  growl: 0.58,
  impact: 0.21,
  radio: 0.36,
} as const;
const MUTE_KEY = "after-the-sirens:mute";

export class WeaponAudio {
  private unlocked = false;
  private musicLevel = 0.14;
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
      if (muted) this.stopVoice();
      if (this.app.soundManager) this.app.soundManager.volume = muted ? 0 : 1;
      button.setAttribute("aria-pressed", String(muted));
      button.textContent = muted ? "Sound off" : "Sound on";
      menuAudio.textContent = button.textContent;
      menuAudio.setAttribute("aria-pressed", String(muted));
    };
    const toggle = () => {
      apply(!this.muted);
      this.syncMusic();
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
    button.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button !== 0) return;
        toggle();
      },
      { signal },
    );
    button.addEventListener(
      "click",
      (event) => {
        if (event.detail === 0) toggle();
      },
      { signal },
    );
    const resume = () => {
      this.unlocked = true;
      this.syncMusic();
      const context = this.app.soundManager?.context;
      if (context && shouldResumeAudio(context.state)) void this.app.soundManager?.resume();
    };
    for (const event of ["pointerdown", "touchend", "keydown"]) {
      document.addEventListener(event, resume, { capture: true, passive: true, signal });
    }
    this.source = new Entity("weapon-audio");
    this.source.addComponent("sound", { positional: false });
    this.app.root.addChild(this.source);
    document.addEventListener("visibilitychange", () => this.syncMusic(), { signal });
    for (const name of [
      "streets",
      "overdrive",
      "ignite",
      "slash",
      "strike",
      "hum",
      "growl",
      "radio",
      "impact",
      "laser",
    ] as const) {
      void loadAsset(app, `${import.meta.env.BASE_URL}audio/${name}.mp3`, "audio")
        .then((asset) => {
          if (signal.aborted) return;
          this.source.sound?.addSlot(name, {
            asset: asset.id,
            loop: name === "overdrive" || name === "streets" || name === "hum" || name === "laser",
            volume: name === "overdrive" ? 0 : name === "streets" ? this.musicLevel : EFFECTS[name],
          });
          this.syncMusic();
        })
        .catch((error) => console.warn("Audio unavailable", name, error));
    }
    void this.load().catch((error) => console.warn("Weapon audio unavailable", error));
  }

  private paused = false;
  private musicGain = 1;
  private effectsGain = 1;
  pause(value: boolean) {
    this.paused = value;
    if (value) this.stopVoice();
    this.syncMusic();
    this.syncBeam();
  }
  private enemyGain = 1;
  private voice?: AudioBufferSourceNode;
  private voiceToken = 0;
  private pendingVoice = false;
  private voiceStart = 0;
  get voiceTime() {
    return this.voice ? this.voice.context.currentTime - this.voiceStart : this.pendingVoice ? 0 : undefined;
  }
  get speaking() {
    return this.pendingVoice || !!this.voice;
  }
  private voiceGain = 1;
  private voiceBus?: GainNode;
  private recordings = new Map<string, Promise<AudioBuffer>>();

  stopVoice() {
    this.voiceToken++;
    this.pendingVoice = false;
    this.voice?.stop();
    this.voice = undefined;
    this.syncMusic();
  }

  speak(line: string, radio = true) {
    const clips = dialogueClips(line);
    const ctx = this.app.soundManager?.context;
    if (!clips.length || !ctx || !this.voiceGain || this.muted || document.hidden) return;
    this.stopVoice();
    this.pendingVoice = true;
    const token = this.voiceToken;
    const next = async () => {
      if (token !== this.voiceToken) return;
      const id = clips.shift();
      if (!id) {
        this.voice = undefined;
        this.syncMusic();
        return;
      }
      try {
        let pending = this.recordings.get(id);
        if (!pending) {
          pending = fetch(import.meta.env.BASE_URL + "audio/voice/" + id + ".mp3")
            .then((res) => {
              if (!res.ok) throw new Error(res.statusText);
              return res.arrayBuffer();
            })
            .then((data) => ctx.decodeAudioData(data));
          if (this.recordings.size >= 10) this.recordings.delete(this.recordings.keys().next().value!);
          this.recordings.set(id, pending);
        }
        const buffer = await pending;
        // Ignore late downloads after a skip, a new call, or a return to menu.
        if (token !== this.voiceToken) return;
        this.pendingVoice = false;
        if (document.hidden) return this.stopVoice();
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        this.voiceBus = gain;
        gain.gain.value = this.voiceGain;
        if (radio) {
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = 3900;
          source.connect(filter).connect(gain);
        } else source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          void next();
        };
        this.voice = source;
        this.voiceStart = ctx.currentTime;
        this.syncMusic();
        source.start();
      } catch {
        this.recordings.delete(id);
        if (token === this.voiceToken) this.stopVoice();
      }
    };
    void next();
  }

  private radioGain = 1;
  private stepGain = 1;
  private uiGain = 1;
  mix(cfg: typeof import("../profile").defaults) {
    this.voiceGain = (cfg.master * cfg.dialogue) / 10000;
    if (this.voiceBus) this.voiceBus.gain.value = this.voiceGain;
    this.musicGain = (cfg.music * cfg.master) / 10000;
    const scale = (cfg.master * cfg.effects) / 1000000;
    this.effectsGain = cfg.weapons * scale;
    this.enemyGain = cfg.enemies * scale;
    this.radioGain = cfg.radio * scale;
    this.stepGain = cfg.environment * scale;
    this.uiGain = cfg.interface * scale;
    this.syncMusic();
    this.syncBeam();
  }
  cue(name: string, map = 0, sprint = false, pan = 0) {
    if (name === "leech") return this.effect("growl", 2.1);
    if (name === "stalker") return this.effect("growl", 0.58);
    if (name === "crawler") return this.effect("growl", 1.14);
    if (name === "swipe") return this.effect("growl", 1.6);
    if (name === "counter") return this.effect("strike", 1.26);
    if (name === "shove") return this.effect("impact", 0.8);
    if (name === "miss") return this.effect("slash", 0.74);
    if (name === "danger") return this.effect("growl", 1.3);
    if (name === "reward") return this.effect("radio", 1.28, this.uiGain);
    const ctx = this.app.soundManager?.context;
    const level =
      name === "reload"
        ? this.effectsGain
        : name === "step" || name === "land"
          ? this.stepGain
          : this.enemyGain;
    if (!ctx || !level || this.muted || this.paused || document.hidden) return;
    if (
      name.startsWith("dredger-") ||
      name.startsWith("mimic-") ||
      name.startsWith("siren-") ||
      name.startsWith("warden-") ||
      name.startsWith("bloom-")
    ) {
      if (!pan || !ctx.createStereoPanner) return guardianSound(ctx, name, ctx.destination, level);
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan * 0.82;
      stereo.connect(ctx.destination);
      guardianSound(ctx, name, stereo, level);
      window.setTimeout(() => stereo.disconnect(), 3000);
      return;
    }
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    const start = ctx.currentTime;
    const steel = map >= 2;
    osc.type = name === "reload" || steel ? "triangle" : "sine";
    osc.frequency.setValueAtTime(
      name === "reload"
        ? 1400
        : name === "step"
          ? [105, 82, 202, 270, 170, 88][map] * (sprint ? 1.2 : 1)
          : steel
            ? 230
            : 160,
      start,
    );
    osc.frequency.exponentialRampToValueAtTime(45, start + 0.09);
    gain.gain.setValueAtTime(level * (sprint ? 1.25 : 1) * (name === "land" ? 0.14 : 0.055), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(start + 0.12);
  }
  private blend = 0;
  private blendGoal = 0;
  private target = 0.14;
  fade(delta: number) {
    const goal = this.source.sound?.slot("overdrive") ? this.blendGoal : 0;
    if (Math.abs(this.target - this.musicLevel) < 0.001 && this.blend === goal) return;
    this.blend += Math.sign(goal - this.blend) * Math.min(Math.abs(goal - this.blend), delta * 1.3);
    this.musicLevel += (this.target - this.musicLevel) * delta * 3;
    this.syncMusic();
  }
  setMusic(scene: "shelter" | "horde" | "menu" | "playing" | "boss" | "finished" | "extract") {
    const target = {
      extract: 0.29,
      shelter: 0.1,
      horde: 0.265,
      menu: 0.14,
      playing: 0.21,
      boss: 0.31,
      finished: 0.09,
    }[scene];
    if (this.target === target) return;
    this.blendGoal = scene === "boss" ? 1 : scene === "extract" ? 0.78 : scene === "horde" ? 0.38 : 0;
    this.target = target;
    this.syncMusic();
  }

  private equipped = false;
  private beaming = false;
  saber(enabled: boolean) {
    if (enabled === this.equipped) return;
    this.equipped = enabled;
    this.syncHum();
    if (enabled) this.effect("ignite");
    else for (const name of ["ignite", "slash", "strike"]) this.source.sound?.slot(name)?.stop();
  }
  private syncHum() {
    const hum = this.source.sound?.slot("hum");
    if (!hum) return;
    hum.volume = EFFECTS.hum * this.effectsGain;
    if (!this.equipped || this.muted || this.paused || document.hidden || !this.unlocked) {
      if (hum.isPlaying) hum.stop();
    } else if (!hum.isPlaying) hum.play();
  }
  beam(enabled: boolean) {
    this.beaming = enabled;
    this.syncBeam();
  }
  private syncBeam() {
    const laser = this.source.sound?.slot("laser");
    if (!laser) return;
    laser.volume = EFFECTS.laser * this.effectsGain;
    if (!this.beaming || this.muted || this.paused || document.hidden || !this.unlocked) {
      if (laser.isPlaying) laser.stop();
    } else if (!laser.isPlaying) laser.play();
  }
  private syncMusic() {
    if (this.voiceBus) this.voiceBus.gain.value = this.muted || document.hidden ? 0 : this.voiceGain;
    if (this.armBus)
      this.armBus.gain.value = this.muted || this.paused || document.hidden ? 0 : this.effectsGain;
    this.syncHum();
    this.syncBeam();
    for (const name of ["streets", "overdrive"]) {
      const track = this.source.sound?.slot(name);
      if (!track) continue;
      track.volume = this.musicLevel * this.musicGain * (this.voice ? 0.4 : 1) * (name === "streets" ? 1 - this.blend : this.blend);
      if (!track.volume || this.paused || this.muted || document.hidden) {
        if (track.isPlaying) track.pause();
      } else if (this.unlocked && !track.isPlaying) {
        if (track.isPaused) track.resume();
        else track.play();
      }
    }
  }

  effect(
    name: keyof typeof EFFECTS,
    pitch = 1,
    level = name === "radio" ? this.radioGain : name === "growl" ? this.enemyGain : this.effectsGain,
  ) {
    const slot = this.source.sound?.slot(name);
    if (!slot || this.muted || document.hidden) return;
    slot.volume = EFFECTS[name] * level;
    slot.pitch = pitch;
    slot.play();
  }

  private armBus?: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private lastArm = "";
  private stage = 0;
  reloadMotion(id: string, p: number) {
    if (this.lastArm !== id || !p) this.stage = 0;
    this.lastArm = id;
    if (!customArm(id)) return;
    const next = reloadStage(id, p);
    if (next > this.stage) this.armSound(id, next);
    this.stage = next;
  }
  private effectBus(ctx: AudioContext) {
    if (!this.armBus) {
      this.armBus = ctx.createGain();
      this.armBus.gain.value = this.effectsGain;
      this.armBus.connect(ctx.destination);
    }
    return this.armBus;
  }
  private armSound(id: ArmId, stage: number) {
    const ctx = this.app.soundManager?.context;
    if (!ctx || this.muted || this.paused || !this.effectsGain || document.hidden) return;
    const key = id + stage;
    let clip = this.buffers.get(key);
    if (!clip) {
      const data = synthesize(id, stage, ctx.sampleRate);
      clip = ctx.createBuffer(1, data.length, ctx.sampleRate);
      clip.getChannelData(0).set(data);
      this.buffers.set(key, clip);
    }
    const source = ctx.createBufferSource();
    source.buffer = clip;
    source.connect(this.effectBus(ctx));
    source.start();
  }
  playShot(type?: string) {
    if (type && customArm(type)) return this.armSound(type, 0);
    const weapon = type && Object.hasOwn(GAIN, type) ? (type as keyof typeof GAIN) : "pistol";
    const asset = this.assets.get(weapon);
    if (this.muted || !asset || !this.source.sound) return;
    if (!this.source.sound.slot(weapon)) {
      this.source.sound.addSlot(weapon, { asset: asset.id, volume: GAIN[weapon], overlap: true });
    }
    this.source.sound.slot(weapon)!.volume = GAIN[weapon] * this.effectsGain;

    this.source.sound.play(weapon);
  }

  destroy() {
    this.armBus?.disconnect();
    this.buffers.clear();
    this.abort.abort();
  }

  private async load() {
    await Promise.all(
      Object.keys(GAIN).map(async (weapon) => {
        const asset = await loadAsset(
          this.app,
          `${import.meta.env.BASE_URL}audio/guns/${weapon}.mp3`,
          "audio",
        );
        this.assets.set(weapon, asset);
      }),
    );
  }
}
