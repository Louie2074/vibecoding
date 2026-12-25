type Phase = "menu" | "playing" | "finished";
type CrewState = "available" | "selected" | "taken";
type Vector = { x: number; y: number };
type Actions = {
  select: (index: number) => void;
  start: () => void;
  pickup: () => void;
  fire: () => void;
  jump: () => void;
};

const CENTER: Vector = { x: 0, y: 0 };
const DEAD_ZONE = 0.12;

export function stickVector(x: number, y: number): Vector {
  const length = Math.hypot(x, y);
  if (length <= DEAD_ZONE) return CENTER;
  const scale = Math.min(1, (length - DEAD_ZONE) / (1 - DEAD_ZONE)) / length;
  return { x: x * scale, y: y * scale };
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
  private readonly connection = this.root.querySelector<HTMLElement>("[data-connection]")!;
  private readonly status = this.root.querySelector<HTMLElement>("[data-combat-status]")!;
  private readonly start = this.root.querySelector<HTMLButtonElement>("[data-start]")!;
  private readonly pickup = this.root.querySelector<HTMLButtonElement>("[data-pickup]")!;
  private readonly fireButton = this.root.querySelector<HTMLButtonElement>("[data-fire]")!;
  private readonly jumpButton = this.root.querySelector<HTMLButtonElement>("[data-jump]")!;
  private readonly events = new AbortController();
  private readonly move: Stick;
  private readonly turn: Stick;
  private readonly crew: { button: HTMLButtonElement; status: HTMLSpanElement }[];
  private firingPointer?: number;

  constructor(labels: string[], actions: Actions) {
    const { signal } = this.events;
    this.move = new Stick(this.root.querySelector<HTMLElement>("[data-move]")!, signal);
    this.turn = new Stick(this.root.querySelector<HTMLElement>("[data-turn]")!, signal, true);
    const list = this.root.querySelector<HTMLElement>("[data-crew]")!;
    this.crew = labels.map((label, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = true;
      const status = document.createElement("span");
      button.append(status);
      button.addEventListener("click", () => actions.select(index), { signal });
      return { button, status };
    });
    list.replaceChildren(...this.crew.map(({ button }) => button));

    this.start.addEventListener("click", actions.start, { signal });
    this.root.querySelector("[data-retry]")!.addEventListener("click", actions.start, { signal });
    this.pickup.addEventListener("click", actions.pickup, { signal });
    this.jumpButton.addEventListener("click", actions.jump, { signal });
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
    return { forward: -this.move.vector.y, strafe: this.move.vector.x, turn: this.turn.vector.x };
  }

  get firing() {
    return this.firingPointer !== undefined;
  }

  setPhase(phase: Phase) {
    this.reset();
    this.shell.dataset.phase = phase;
    for (const panel of this.phases) panel.hidden = panel.dataset.phasePanel !== phase;
  }

  updateLobby(message: string, states: CrewState[], connected: boolean) {
    if (this.connection.textContent !== message) this.connection.textContent = message;
    this.start.disabled = !connected || !states.includes("selected");
    states.forEach((state, index) => {
      const { button, status } = this.crew[index];
      button.disabled = !connected || state === "taken";
      button.setAttribute("aria-pressed", String(state === "selected"));
      status.textContent = state === "taken" ? "In use" : state === "selected" ? "Selected" : "Available";
    });
  }

  updateCombat(text: string, alive: boolean, action?: string) {
    const status = alive ? text : "You’re down. Your crew can still keep going.";
    if (this.status.textContent !== status) this.status.textContent = status;
    const label = action ?? "Pick up";
    if (this.pickup.textContent !== label) this.pickup.textContent = label;
    this.pickup.disabled = !alive || !action;
    if (!alive) this.reset();
    this.fireButton.disabled = !alive;
    this.jumpButton.disabled = !alive;
  }

  reset() {
    this.move.reset();
    this.turn.reset();
    this.stopFire();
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
}
