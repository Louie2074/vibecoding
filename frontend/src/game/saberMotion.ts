import { WEAPONS } from "../../../shared/weapons";

// Camera-space grip and blade angles. The blade points up its local Y axis.
type Key = [time: number, x: number, y: number, z: number, pitch: number, roll: number];
const guard: Key = [0, 0.155, -0.155, -0.395, -39, -6];
const cuts: Key[][] = [
  [
    guard,
    [0.09, 0.17, -0.12, -0.41, -28, -16],
    [0.25, 0.055, -0.105, -0.53, -44, 21],
    [0.46, -0.105, -0.16, -0.51, -52, 75],
    [0.62, -0.087, -0.17, -0.48, -58, 83],
    [1, 0.155, -0.155, -0.395, -39, -6],
  ],
  [
    guard,
    [0.12, 0.105, -0.16, -0.43, -36, 41],
    [0.3, 0.04, -0.095, -0.52, -42, 10],
    [0.48, 0.18, -0.085, -0.47, -48, -49],
    [0.63, 0.198, -0.11, -0.43, -45, -55],
    [1, 0.155, -0.155, -0.395, -39, -6],
  ],
];

export const swingDuration = WEAPONS.lightsaber.cooldown;
export function saberPose(age: number, backhand: boolean, reduced: boolean) {
  const keys = cuts[Number(backhand)];
  const t = Math.max(0, Math.min(1, age / swingDuration));
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < t) i++;
  const a = keys[i - 1],
    b = keys[i];
  const u = (t - a[0]) / (b[0] - a[0]);
  const blend = u * u * (3 - 2 * u);
  const axis = (n: number) => guard[n] + (a[n] + (b[n] - a[n]) * blend - guard[n]) * (reduced ? 0.22 : 1);
  return { x: axis(1), y: axis(2), z: axis(3), pitch: axis(4), roll: axis(5) };
}
