import {
  applyMovement, MAX_PENDING_INPUTS, MOVEMENT_STEP,
  type MovementCommand, type PlayerInput, type Pose,
} from "../../../shared/movement";

type Snapshot = Pose & { inputAck: number };

export class MovementPrediction {
  private pose?: Pose;
  private pending: MovementCommand[] = [];
  private sequence = 0;
  private remainder = 0;

  reconcile(snapshot: Snapshot, map: string[]) {
    this.pending = this.pending.filter(({ sequence }) => sequence > snapshot.inputAck);
    this.sequence = Math.max(this.sequence, snapshot.inputAck);
    this.pose = { x: snapshot.x, y: snapshot.y, angle: snapshot.angle, airTime: snapshot.airTime };
    for (const input of this.pending) applyMovement(this.pose, input, MOVEMENT_STEP, map);
  }

  advance(input: PlayerInput, delta: number, map: string[]) {
    const commands: MovementCommand[] = [];
    if (!this.pose) return { pose: undefined, commands };
    const active = Boolean(input.forward || input.strafe || input.turn || input.jump || this.pose.airTime);
    this.remainder = active ? this.remainder + delta : 0;
    let jump = input.jump;
    while (this.remainder + 1e-9 >= MOVEMENT_STEP && this.pending.length < MAX_PENDING_INPUTS) {
      this.remainder = Math.max(0, this.remainder - MOVEMENT_STEP);
      const command = { ...input, jump, sequence: ++this.sequence };
      jump = false;
      this.pending.push(command);
      commands.push(command);
      applyMovement(this.pose, command, MOVEMENT_STEP, map);
    }
    const pose = { ...this.pose };
    if (this.pending.length < MAX_PENDING_INPUTS && active) {
      applyMovement(pose, { ...input, jump }, this.remainder, map);
    } else {
      // Don't accumulate a catch-up burst if the connection is stalled.
      this.remainder = 0;
    }
    return { pose, commands };
  }

  get lastSequence() {
    return this.sequence;
  }
}
