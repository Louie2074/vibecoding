import { type ArmId, WEAPON_POSE } from "../game/armory";

// Body frequency, decay seconds, noise filter, metallic resonance, action delay, reload teeth.
const voices: Record<ArmId, number[]> = {
  revolver: [104, 0.42, 0.68, 1570, 0.059, 6],
  machinepistol: [211, 0.115, 0.92, 2700, 0.032, 1],
  sawedoff: [59, 0.55, 0.38, 570, 0.093, 2],
  carbine: [155, 0.215, 0.72, 1810, 0.048, 3],
  flechette: [312, 0.245, 0.88, 3850, 0.017, 5],
  marksman: [86, 0.64, 0.8, 1190, 0.16, 1],
  hurricane: [183, 0.1, 0.28, 2220, 0.025, 4],
  lmg: [94, 0.245, 0.54, 785, 0.068, 7],
  railgun: [48, 0.78, 0.32, 1240, 0.12, 3],
  shredder: [72, 0.32, 0.44, 940, 0.045, 2],
};
export function synthesize(id: ArmId, stage: number, rate: number) {
  const [bass, tail, cut, ring, delay, teeth] = voices[id];
  const samples = new Float32Array(Math.ceil(rate * (stage === 0 ? tail + 0.1 : 0.24)));
  let seed = ring + stage;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function layer(
    start: number,
    decay: number,
    level: number,
    hz: number,
    end: number,
    hiss: number,
    filter: number,
  ) {
    let phase = 0,
      low = 0;
    for (let i = Math.round(start * rate), j = 0; i < samples.length; j++, i++) {
      const t = j / rate;
      if (t > decay * 6) break;
      phase += (Math.PI * 2 * (end + (hz - end) * Math.exp((-4 * t) / decay))) / rate;
      low += filter * (noise() - low);
      samples[i] += level * Math.exp(-t / decay) * (Math.sin(phase) * (1 - hiss) + hiss * low);
    }
  }
  function clack(t: number, weight: number, f: number) {
    layer(t, 0.009, weight, f * 2, f, 0.77, 0.9);
    layer(t + 0.002, 0.021, weight * 0.6, f * 0.26, f * 0.14, 0.38, 0.65);
    layer(t + 0.004, 0.024, weight * 0.14, f, f, 0.05, 1);
  }
  if (!stage) {
    layer(0, 0.009, 1.2, ring, ring / 3, 0.93, 1);
    layer(0, tail * 0.24, 0.75, bass * 3.5, bass, 0.35, cut);
    layer(0.003, tail * 0.28, 1.55, bass, bass, 0.98, cut);
    clack(delay, 0.55, ring);
    switch (id) {
      case "railgun":
        layer(0, 0.25, 0.42, 4600, 75, 0.08, 0.9);
        layer(0.045, 0.16, 0.33, 110, 1380, 0.15, 0.7);
        break;
      case "flechette":
        for (let i = 0; i < 5; i++) layer(i * 0.006, 0.044, 0.25, 3400 - i * 270, 540, 0.18, 0.9);
        break;
      case "marksman":
      case "revolver":
        layer(tail * 0.33, 0.09, 0.46, bass, bass * 0.8, 0.94, 0.49);
        break;
      case "sawedoff":
      case "shredder":
        layer(0.018, 0.086, 1.1, 225, 42, 0.8, 0.52);
        break;
      case "lmg":
      case "carbine":
        clack(delay * 1.55, 0.46, ring * 0.7);
        break;
      case "hurricane":
        layer(0.01, 0.03, 0.43, 550, 118, 0.21, 0.4);
        break;
      case "machinepistol":
        clack(0.019, 0.48, 2100);
        break;
    }
  } else {
    const f = ring * (stage === 1 ? 1.2 : stage === 2 ? 0.76 : 0.95);
    clack(0, 0.85, f);
    if (stage === 1) layer(0.012, 0.05, 0.53, 400, 110, 0.94, 0.34);
    if (stage === 2) for (let i = 0; i < teeth; i++) clack(0.016 + i * 0.019, 0.52, f * (1 + i * 0.04));
    if (stage === 3) {
      clack(0.03 + delay * 0.29, 1, f * 0.68);
      layer(0.04, 0.03, 0.44, bass * 2, bass, 0.5, 0.45);
    }
    if (id === "railgun") layer(0, 0.091, 0.26, stage === 1 ? 1600 : 230, stage === 1 ? 130 : 1900, 0.08, 0.8);
  }
  for (let i = 0; i < samples.length; i++)
    samples[i] = Math.tanh(samples[i]) * (stage ? 0.32 : 0.49) * Math.min(1, (samples.length - i) / 160);
  return samples;
}

// Crossings come from the kit clock. Pausing, quick reloads and weapon changes
// never leave delayed callbacks from a previous magazine.
export function reloadStage(id: ArmId, p: number) {
  const [a, b, c] = WEAPON_POSE[id].slice(5);
  return p >= c ? 3 : p >= b ? 2 : p >= a ? 1 : 0;
}
