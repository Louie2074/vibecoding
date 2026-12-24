import { moveInCity } from "./cityMap.js";

export const MOVEMENT_STEP = 1 / 60;
export const MAX_PENDING_INPUTS = 24;

export type Pose = { x: number; y: number; angle: number };
export type PlayerInput = { forward: number; strafe: number; turn: number };
export type MovementCommand = PlayerInput & { sequence: number };

export function applyMovement(pose: Pose, input: PlayerInput, delta: number, map?: string[]) {
  pose.angle += input.turn * delta * 2.25;
  if (!input.forward && !input.strafe) return;
  const step = 2.35 * delta / Math.max(1, Math.hypot(input.forward, input.strafe));
  const cos = Math.cos(pose.angle);
  const sin = Math.sin(pose.angle);
  moveInCity(pose, (cos * input.forward - sin * input.strafe) * step,
    (sin * input.forward + cos * input.strafe) * step, map);
}
