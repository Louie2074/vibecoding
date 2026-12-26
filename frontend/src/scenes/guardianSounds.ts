// Each cue uses short, filtered transients plus a pitched body. No sample downloads.
export function guardianSound(ctx: AudioContext, cue: string, destination: AudioNode, level: number) {
  const now = ctx.currentTime;
  function layer(
    type: OscillatorType | "noise",
    from: number,
    to: number,
    length: number,
    volume: number,
    delay = 0,
    attack = 0.008,
  ) {
    const t = now + delay,
      end = t + length,
      amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(volume * level, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    amp.connect(destination);
    if (type === "noise") {
      const src = ctx.createBufferSource(),
        f = ctx.createBiquadFilter();
      src.buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
      const samples = src.buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      f.type = "bandpass";
      f.Q.value = 1.4;
      f.frequency.setValueAtTime(from, t);
      f.frequency.exponentialRampToValueAtTime(to, end);
      src.connect(f).connect(amp);
      src.start(t);
      src.stop(end);
    } else {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, end);
      osc.connect(amp);
      osc.start(t);
      osc.stop(end);
    }
  }
  if (cue.startsWith("dredger-") || cue.startsWith("mimic-")) {
    const deep = cue.startsWith("dredger"),
      f = deep ? 95 : 670,
      wind = cue.endsWith("wind"),
      fall = cue.endsWith("fall");
    layer(
      deep ? "triangle" : "sawtooth",
      f,
      wind ? f * 2.3 : fall ? 30 : f * 0.48,
      fall ? 1.1 : wind ? 0.67 : 0.32,
      deep ? 0.45 : 0.13,
      0,
      wind ? 0.2 : 0.005,
    );
    layer("noise", deep ? 900 : 4400, wind ? 2500 : 130, wind ? 0.55 : 0.35, 0.4);
    return;
  }
  switch (cue) {
    case "siren-start":
    case "siren-shift":
      for (const hz of [77, 113, 166])
        layer("sawtooth", hz, cue === "siren-start" ? hz * 0.45 : hz * 3, 1.1, 0.086, 0, 0.19);
      layer("noise", 1700, 140, 0.65, 0.32);
      break;
    case "siren-lock":
      for (let i = 0; i < 3; i++) layer("triangle", 440 + i * 165, 815 + i * 165, 0.13, 0.17, 0.17 * i);
      break;
    case "siren-salvo":
      for (let i = 0; i < 3; i++) layer("sawtooth", 1510, 72, 0.32, 0.15, i * 0.058);
      layer("noise", 3200, 625, 0.29, 0.32);
      break;
    case "siren-ram":
      layer("sawtooth", 86, 275, 0.55, 0.19, 0, 0.14);
      layer("noise", 250, 3800, 0.68, 0.44, 0, 0.2);
      break;
    case "siren-pulse":
      layer("sine", 162, 34, 0.82, 0.54);
      layer("triangle", 770, 105, 0.67, 0.19);
      layer("noise", 1900, 55, 0.52, 0.35);
      break;
    case "siren-fall":
      for (let i = 0; i < 3; i++) layer("noise", 1520, 47, 0.88, 0.37, i * 0.15);
      layer("sawtooth", 530, 29, 1.4, 0.22);
      break;
    case "warden-entry":
    case "warden-wind":
      layer("sawtooth", 53, cue === "warden-entry" ? 31 : 127, 0.84, 0.13, 0, 0.34);
      for (const t of [0, 0.19, 0.38]) {
        layer("noise", 2800, 290, 0.19, 0.32, t);
        layer("triangle", 410, 109, 0.26, 0.17, t);
      }
      break;
    case "warden-rush":
      layer("noise", 350, 2500, 0.55, 0.48, 0, 0.1);
      for (const t of [0, 0.16, 0.32]) layer("sine", 142, 38, 0.28, 0.43, t);
      break;
    case "warden-smash":
      layer("sine", 185, 28, 0.78, 0.68);
      layer("noise", 2250, 60, 0.65, 0.58);
      for (const hz of [442, 694, 1040]) layer("triangle", hz, hz * 0.8, 0.56, 0.057, 0.035);
      break;
    case "bloom-entry":
    case "bloom-wind":
      layer("noise", 430, 3400, 0.84, 0.4, 0, 0.48);
      for (const hz of [235, 249]) layer("triangle", hz, cue === "bloom-entry" ? 96 : 760, 0.82, 0.12, 0, 0.34);
      break;
    case "bloom-spit":
      layer("noise", 5500, 450, 0.6, 0.47);
      for (let i = 0; i < 6; i++) layer("sine", 450 + i * 76, 70, 0.16, 0.24, i * 0.036);
      break;
    case "warden-fall":
    case "bloom-fall":
      layer("noise", 1800, 100, 1, 0.42);
      layer(cue === "warden-fall" ? "sawtooth" : "triangle", cue === "warden-fall" ? 96 : 820, 31, 0.95, 0.2);
  }
}
