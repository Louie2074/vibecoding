import { moveInCity } from "./cityMap.js";

export const MOVEMENT_STEP = 1 / 60;
export const EYE_HEIGHT = 1.62;

export const JUMP_SECONDS = 0.65;
export const FLY_CEILING = 6.4;
export const FLY_SPEED = 4.4;
export const FLY_DROP = 3.6;
export type Pose = {
  x: number;
  y: number;
  angle: number;
  pitch?: number;
  airTime?: number;
  altitude?: number;
  suited?: boolean;
};
export type PlayerInput = {
  forward: number;
  strafe: number;
  turn: number;
  jump?: boolean;
  thrust?: boolean;
  sprint?: boolean;
  aim?: boolean;
  speed?: number;
};

export function jumpHeight(airTime = 0) {
  const phase = airTime / JUMP_SECONDS;
  return 1.24 * phase * (1 - phase);
}

export function eyeHeight(pose: { airTime?: number; altitude?: number }) {
  return EYE_HEIGHT + jumpHeight(pose.airTime) + (pose.altitude ?? 0);
}

export function applyFlight(pose: Pose, input: PlayerInput, delta: number) {
  if (!pose.suited) {
    pose.altitude = 0;
    return;
  }
  const rising = !!(input.thrust || input.jump);
  const altitude = pose.altitude ?? 0;
  pose.altitude = Math.max(0, Math.min(FLY_CEILING, altitude + (rising ? FLY_SPEED : -FLY_DROP) * delta));
}

export function applyMovement(pose: Pose, input: PlayerInput, delta: number, map?: string[]) {
  if (pose.airTime !== undefined && delta > 0) {
    const remaining = pose.airTime > 0 ? pose.airTime : input.jump ? JUMP_SECONDS : 0;
    pose.airTime = Math.max(0, remaining - delta);
  }
  pose.angle += input.turn * delta * 3.4;
  if (!input.forward && !input.strafe) return;
  const step = 5.8 * (input.speed ?? 1) * delta / Math.max(1, Math.hypot(input.forward, input.strafe));
  const cos = Math.cos(pose.angle);
  const sin = Math.sin(pose.angle);
  moveInCity(pose, (cos * input.forward - sin * input.strafe) * step,
    (sin * input.forward + cos * input.strafe) * step, map);
}
