import { moveInCity } from "./cityMap.js";

export const MOVEMENT_STEP = 1 / 60;
export const MAX_PENDING_INPUTS = 24;

export const JUMP_SECONDS = 0.65;
export type Pose = { x: number; y: number; angle: number; airTime?: number };
export type PlayerInput = { forward: number; strafe: number; turn: number; jump?: boolean };
export type MovementCommand = PlayerInput & { sequence: number };

export function jumpHeight(airTime = 0) {
  const phase = airTime / JUMP_SECONDS;
  return 1.24 * phase * (1 - phase);
}

export function applyMovement(pose: Pose, input: PlayerInput, delta: number, map?: string[]) {
  if (pose.airTime !== undefined && delta > 0) {
    const remaining = pose.airTime > 0 ? pose.airTime : input.jump ? JUMP_SECONDS : 0;
    pose.airTime = Math.max(0, remaining - delta);
  }
  pose.angle += input.turn * delta * 2.25;
  if (!input.forward && !input.strafe) return;
  const step = 2.35 * delta / Math.max(1, Math.hypot(input.forward, input.strafe));
  const cos = Math.cos(pose.angle);
  const sin = Math.sin(pose.angle);
  moveInCity(pose, (cos * input.forward - sin * input.strafe) * step,
    (sin * input.forward + cos * input.strafe) * step, map);
}
