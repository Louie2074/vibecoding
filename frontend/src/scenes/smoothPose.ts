import type { Pose } from "../../../shared/movement";
export type { Pose } from "../../../shared/movement";

export function shortestAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

// Blend server snapshots on each render frame instead of rendering each
// 20 Hz position as a step. Large corrections are teleports, not movement.
export function smoothPose(
  previous: Pose | undefined,
  target: Pose,
  deltaSeconds: number,
): Pose {
  const { x, y, angle } = target;
  const air = target.airTime === undefined ? {} : { airTime: target.airTime };
  if (!previous || Math.hypot(target.x - previous.x, target.y - previous.y) > 1) {
    return { x, y, angle, ...air };
  }
  const blend = 1 - Math.exp(-deltaSeconds / 0.032);
  if (air.airTime && previous.airTime && air.airTime < previous.airTime) {
    air.airTime = previous.airTime + (air.airTime - previous.airTime) * blend;
  }
  return {
    x: previous.x + (x - previous.x) * blend,
    y: previous.y + (y - previous.y) * blend,
    angle: previous.angle + shortestAngle(angle - previous.angle) * blend,
    ...air,
  };
}
