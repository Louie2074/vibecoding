// Camera-space dimensions in centimetres. The muzzle points down local -Z.
export const WEAPON_POSE = {
  // pitch, yaw, reload roll, reload pitch, kick, latch / feed / lock times
  revolver: [8, 10, 36, 22, 1.3, 0.14, 0.53, 0.81],
  machinepistol: [7, 9, -24, 18, 0.46, 0.12, 0.58, 0.85],
  sawedoff: [9, 10, 16, 9, 1.55, 0.15, 0.55, 0.83],
  carbine: [7, 8, -42, 12, 0.68, 0.17, 0.62, 0.84],
  flechette: [8, 9, 32, -8, 0.86, 0.21, 0.6, 0.86],
  marksman: [6, 8, 26, 6, 1.18, 0.11, 0.56, 0.79],
  hurricane: [8, 10, -32, 23, 0.38, 0.18, 0.65, 0.83],
  lmg: [7, 8, 18, -5, 0.8, 0.15, 0.54, 0.84],
  railgun: [7, 8, 44, 4, 1.36, 0.16, 0.51, 0.82],
  shredder: [8, 9, -46, 8, 1.08, 0.2, 0.57, 0.87],
} as const;
export type ArmId = keyof typeof WEAPON_POSE;
export function customArm(id: string): id is ArmId {
  return Object.hasOwn(WEAPON_POSE, id);
}
function ramp(x: number, a: number, b: number) {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
export function mechanism(id: ArmId, p: number, kick: number) {
  const [pitch, yaw, roll, lift, power, a, b, c] = WEAPON_POSE[id];
  const window = (start: number, peak: number, end: number, stop: number) =>
    ramp(p, start, peak) * (1 - ramp(p, end, stop));
  const tilt = window(0, a + 0.08, c, 1),
    open = window(0.03, a, c - 0.1, c);
  const out = window(a, (a + b) / 2, (a + b) / 2 + 0.04, b);
  const rack = window(c - 0.12, c - 0.04, c, 0.97);
  const turn = ramp(p, a, b);
  const recoil = power * kick * kick;
  return {
    pitch: pitch + lift * tilt + recoil * 6,
    yaw: yaw + tilt * 14,
    roll: roll * tilt,
    tilt,
    open,
    out,
    rack,
    turn,
    recoil,
  };
}
