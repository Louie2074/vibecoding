type Phase = "menu" | "playing" | "finished";
type Vector = { x: number; y: number };
type Actions = {
  start: () => void;
  pickup: () => void;
  fire: () => void;
  look: (dx: number, dy: number) => void;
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

export function aimDelta(dx: number, dy: number, sensitivity: number, zoom: boolean, invert: boolean) {
  const scale = ((0.008 * sensitivity) / 100) * (zoom ? 0.5 : 1);
  return { yaw: dx * scale, pitch: dy * scale * (invert ? 1 : -1) * 0.78 };
}

// Keep tracking a target when the firing thumb runs out of room to swipe.
export function fireSteer(offset: number) {
  return Math.sign(offset) * Math.max(0, Math.min(1, (Math.abs(offset) - 42) / 24));
}

class Stick {
  sprint = false;
  private pointer?: number;
  vector = CENTER;

  constructor(
    private readonly pad: HTMLElement,
    signal: AbortSignal,
  ) {
    const update = (event: PointerEvent) => {
      const { width, height, left, top } = this.pad.getBoundingClientRect();
      const radius = Math.min(width, height) * 0.36;
      if (!radius) return;
      this.vector = stickVector(
        (event.clientX - left - width / 2) / radius,
        (event.clientY - top - height / 2) / radius,
      );
      this.sprint = event.clientY < top + height / 2 - radius * 1.3 && this.vector.y < -0.65;
      this.pad.classList.toggle("running", this.sprint);
      this.pad.style.setProperty("--stick-x", `${this.vector.x * radius}px`);
      this.pad.style.setProperty("--stick-y", `${this.vector.y * radius}px`);
    };
    pad.addEventListener(
      "pointerdown",
      (event) => {
        if (this.pointer !== undefined || event.button !== 0) return;
        this.pointer = event.pointerId;
        pad.setPointerCapture(event.pointerId);
        update(event);
      },
      { signal },
    );
    pad.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerId === this.pointer) update(event);
      },
      { signal },
    );
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      pad.addEventListener(
        type,
        (event) => {
          if (event.pointerId === this.pointer) this.reset();
        },
        { signal },
      );
    }
  }

  reset() {
    const pointer = this.pointer;
    this.pointer = undefined;
    if (pointer !== undefined && this.pad.hasPointerCapture(pointer)) {
      this.pad.releasePointerCapture(pointer);
    }
    this.vector = CENTER;
    this.sprint = false;
    this.pad.classList.remove("running");
    this.pad.style.removeProperty("--stick-x");
    this.pad.style.removeProperty("--stick-y");
  }
}

export class TouchControls {
  private readonly shell = document.querySelector<HTMLElement>("#game-shell")!;
  private readonly root = this.shell.querySelector<HTMLElement>("#touch-ui")!;
  private readonly phases = [...this.root.querySelectorAll<HTMLElement>("[data-phase-panel]")];

  private readonly pickup = this.root.querySelector<HTMLButtonElement>("[data-pickup]")!;
  private readonly switchButton = this.shell.querySelector<HTMLButtonElement>("[data-switch]")!;
  private readonly fireButton = this.root.querySelector<HTMLButtonElement>("[data-fire]")!;
  private readonly jumpButton = this.root.querySelector<HTMLButtonElement>("[data-jump]")!;
  private readonly events = new AbortController();
  private readonly move: Stick;
  private readonly drags = new Map<number, Vector>();
  private firingPointer?: number;
  private fireStartX = 0;
  steering = 0;
  private jumpPointer?: number;

  constructor(actions: Actions) {
    const { signal } = this.events;
    this.move = new Stick(this.root.querySelector<HTMLElement>("[data-move]")!, signal);
    const surface = this.root.querySelector<HTMLElement>("[data-turn]")!;
    // Track both aim surfaces independently so releasing Move never stops Fire.
    for (const pad of [surface, this.fireButton]) {
      pad.addEventListener(
        "pointerdown",
        (e) => {
          if (e.button !== 0 || (pad === this.fireButton && this.firingPointer !== undefined)) return;
          pad.setPointerCapture(e.pointerId);
          this.drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pad === this.fireButton) {
            this.firingPointer = e.pointerId;
            this.fireStartX = e.clientX;
            pad.classList.add("firing");
            actions.fire();
          }
        },
        { signal },
      );
      pad.addEventListener(
        "pointermove",
        (e) => {
          const last = this.drags.get(e.pointerId);
          if (!last) return;
          actions.look(e.clientX - last.x, e.clientY - last.y);
          if (e.pointerId === this.firingPointer) this.steering = fireSteer(e.clientX - this.fireStartX);
          last.x = e.clientX;
          last.y = e.clientY;
        },
        { signal },
      );
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
        pad.addEventListener(
          type,
          (e) => {
            this.drags.delete(e.pointerId);
            if (this.firingPointer === e.pointerId) this.stopFire();
          },
          { signal },
        );
    }
    window.addEventListener("orientationchange", () => this.reset(), { signal });
    // Secondary fingers do not reliably generate click while the stick is held.
    for (const button of [
      this.pickup,
      this.switchButton,
      ...this.shell.querySelectorAll<HTMLButtonElement>("#aim,#reload,#pause"),
    ]) {
      button.addEventListener(
        "pointerdown",
        (e) => {
          if (e.pointerType === "touch" && !e.isPrimary && !button.disabled) {
            e.preventDefault();
            button.click();
          }
        },
        { signal },
      );
    }
    this.root.querySelector("[data-retry]")!.addEventListener("click", actions.start, { signal });
    this.pickup.addEventListener("click", actions.pickup, { signal });
    this.switchButton.addEventListener("click", actions.switchWeapon, { signal });
    this.jumpButton.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button !== 0 || this.jumpPointer !== undefined || this.jumpButton.disabled) return;
        this.jumpPointer = event.pointerId;
        this.jumpButton.setPointerCapture(event.pointerId);
        actions.jump();
      },
      { signal },
    );
    this.jumpButton.addEventListener(
      "click",
      (event) => {
        if (event.detail === 0) actions.jump();
      },
      { signal },
    );
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      this.jumpButton.addEventListener(
        type,
        (event) => {
          if (event.pointerId === this.jumpPointer) this.stopJump();
        },
        { signal },
      );
    }
    this.fireButton.addEventListener(
      "click",
      (event) => {
        if (event.detail === 0) actions.fire();
      },
      { signal },
    );
    this.setPhase("menu");
  }

  get input() {
    return {
      forward: -this.move.vector.y,
      strafe: this.move.vector.x,
      sprint: this.move.sprint && !this.firing,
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

  updateCombat(alive: boolean, action?: string, canSwitch = false, flying = false, dash = false) {
    const label = action ?? "Interact";
    if (this.pickup.textContent !== label) this.pickup.textContent = label;
    this.pickup.hidden = this.pickup.disabled = !alive || !action;
    this.switchButton.hidden = this.switchButton.disabled = !alive || !canSwitch;
    if (!alive) this.reset();
    this.fireButton.disabled = !alive;
    this.jumpButton.disabled = !alive;
    const jumpLabel = dash ? "Dash" : flying ? "Fly" : "Jump";
    if (this.jumpButton.textContent !== jumpLabel) this.jumpButton.textContent = jumpLabel;
  }

  reset() {
    this.move.reset();
    this.drags.clear();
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
    this.steering = 0;
    this.firingPointer = undefined;
    this.fireButton.classList.remove("firing");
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
