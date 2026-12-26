type Phase = "menu" | "playing" | "finished";
type Vector = { x: number; y: number };
type Actions = {
  start: () => void;
  pickup: () => void;
  fire: () => void;
  jump: () => void;
  switchWeapon: () => void;
};

const CENTER: Vector = { x: 0, y: 0 };
const DEAD_ZONE = 0.12;

export function stickVector(x: number, y: number): Vector {
  const length = Math.hypot(x, y);
  if (length <= DEAD_ZONE) return CENTER;
  const scale = Math.min(1, (length - DEAD_ZONE) / (1 - DEAD_ZONE)) / length;
  return { x: x * scale, y: y * scale };
}

export function acceptsMouseCombat(touchLayout: boolean, pointerType: string) {
  return !touchLayout && pointerType === "mouse";
}

class Stick {
  private pointer?: number;
  vector = CENTER;

  constructor(private readonly pad: HTMLElement, signal: AbortSignal, horizontal = false) {
    const update = (event: PointerEvent) => {
      const { width, height, left, top } = this.pad.getBoundingClientRect();
      const radius = Math.min(width, height) * 0.36;
      if (!radius) return;
      this.vector = stickVector(
        (event.clientX - left - width / 2) / radius,
        horizontal ? 0 : (event.clientY - top - height / 2) / radius,
      );
      this.pad.style.setProperty("--stick-x", `${this.vector.x * radius}px`);
      this.pad.style.setProperty("--stick-y", `${this.vector.y * radius}px`);
    };
    pad.addEventListener("pointerdown", (event) => {
      if (this.pointer !== undefined || event.button !== 0) return;
      this.pointer = event.pointerId;
      pad.setPointerCapture(event.pointerId);
      update(event);
    }, { signal });
    pad.addEventListener("pointermove", (event) => {
      if (event.pointerId === this.pointer) update(event);
    }, { signal });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      pad.addEventListener(type, (event) => {
        if (event.pointerId === this.pointer) this.reset();
      }, { signal });
    }
  }

  reset() {
    const pointer = this.pointer;
    this.pointer = undefined;
    if (pointer !== undefined && this.pad.hasPointerCapture(pointer)) {
      this.pad.releasePointerCapture(pointer);
    }
    this.vector = CENTER;
    this.pad.style.removeProperty("--stick-x");
    this.pad.style.removeProperty("--stick-y");
  }
}

export class TouchControls {
  private readonly shell = document.querySelector<HTMLElement>("#game-shell")!;
  private readonly root = this.shell.querySelector<HTMLElement>("#touch-ui")!;
  private readonly phases = [...this.root.querySelectorAll<HTMLElement>("[data-phase-panel]")];
  private readonly status = this.root.querySelector<HTMLElement>("[data-combat-status]")!;
  private readonly pickup = this.root.querySelector<HTMLButtonElement>("[data-pickup]")!;
  private readonly switchButton = this.shell.querySelector<HTMLButtonElement>("[data-switch]")!;
  private readonly fireButton = this.root.querySelector<HTMLButtonElement>("[data-fire]")!;
  private readonly jumpButton = this.root.querySelector<HTMLButtonElement>("[data-jump]")!;
  private readonly events = new AbortController();
  private readonly move: Stick;
  private readonly turn: Stick;
  private firingPointer?: number;
  private jumpPointer?: number;

  constructor(actions: Actions) {
    const { signal } = this.events;
    this.move = new Stick(this.root.querySelector<HTMLElement>("[data-move]")!, signal);
    this.turn = new Stick(this.root.querySelector<HTMLElement>("[data-turn]")!, signal);
    this.root.querySelector("[data-retry]")!.addEventListener("click", actions.start, { signal });
    this.pickup.addEventListener("click", actions.pickup, { signal });
    this.switchButton.addEventListener("click", actions.switchWeapon, { signal });
    this.jumpButton.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || this.jumpButton.disabled) return;
      this.jumpPointer = event.pointerId;
      this.jumpButton.setPointerCapture(event.pointerId);
      actions.jump();
    }, { signal });
    this.jumpButton.addEventListener("click", (event) => {
      if (event.detail === 0) actions.jump();
    }, { signal });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      this.jumpButton.addEventListener(type, (event) => {
        if (event.pointerId === this.jumpPointer) this.stopJump();
      }, { signal });
    }
    this.fireButton.addEventListener("pointerdown", (event) => {
      if (this.firingPointer !== undefined || event.button !== 0) return;
      this.firingPointer = event.pointerId;
      this.fireButton.setPointerCapture(event.pointerId);
      actions.fire();
    }, { signal });
    this.fireButton.addEventListener("click", (event) => {
      if (event.detail === 0) actions.fire();
    }, { signal });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      this.fireButton.addEventListener(type, (event) => {
        if (event.pointerId === this.firingPointer) this.stopFire();
      }, { signal });
    }
    this.setPhase("menu");
  }

  get input() {
    return {
      forward: -this.move.vector.y,
      strafe: this.move.vector.x,
      turn: this.turn.vector.x,
      look: -this.turn.vector.y,
    };
  }

  get firing() {
    return this.firingPointer !== undefined;
  }

  get jumping() {
    return this.jumpPointer !== undefined;
  }

  setPhase(phase: Phase) {
    this.reset();
    this.shell.dataset.phase = phase;
    for (const panel of this.phases) panel.hidden = panel.dataset.phasePanel !== phase;
  }

  updateCombat(text: string, alive: boolean, action?: string, canSwitch = false, flying = false) {
    const status = alive ? text : "Graham is down.";
    if (this.status.textContent !== status) this.status.textContent = status;
    const label = action ?? "Interact";
    if (this.pickup.textContent !== label) this.pickup.textContent = label;
    this.pickup.disabled = !alive || !action;
    this.switchButton.disabled = !alive || !canSwitch;
    if (!alive) this.reset();
    this.fireButton.disabled = !alive;
    this.jumpButton.disabled = !alive;
    const jumpLabel = flying ? "Fly" : "Jump";
    if (this.jumpButton.textContent !== jumpLabel) this.jumpButton.textContent = jumpLabel;
  }

  reset() {
    this.move.reset();
    this.turn.reset();
    this.stopFire();
    this.stopJump();
  }

  destroy() {
    this.reset();
    this.events.abort();
    this.setPhase("menu");
  }

  private stopFire() {
    const pointer = this.firingPointer;
    this.firingPointer = undefined;
    if (pointer !== undefined && this.fireButton.hasPointerCapture(pointer)) {
      this.fireButton.releasePointerCapture(pointer);
    }
  }

  private stopJump() {
    const pointer = this.jumpPointer;
    this.jumpPointer = undefined;
    if (pointer !== undefined && this.jumpButton.hasPointerCapture(pointer)) {
      this.jumpButton.releasePointerCapture(pointer);
    }
  }
}
