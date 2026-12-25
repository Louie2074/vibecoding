type HudState = {
  health: number;
  alive: boolean;
  fighter: string;
  weapon: string;
  weaponColor: number;
  points: number;
  kills: number;
  dispatch: string;
  objective: string;
  boss: string;
  bossRatio: number;
  prompt: string;
};

type Panel = { x: number; y: number; w: number; h: number };

export function combatHudLayout(width: number, height: number, touch: boolean) {
  const s = width / 960;
  if (touch) {
    return {
      healthPanel: { x: 24 * s, y: 76 * s, w: 190 * s, h: 66 * s } satisfies Panel,
      weaponPanel: { x: 226 * s, y: 76 * s, w: 190 * s, h: 66 * s } satisfies Panel,
      health: { x: 34 * s, y: 96 * s },
      fighter: { x: 35 * s, y: 85 * s },
      loadout: { x: 236 * s, y: 97 * s },
      score: { x: 236 * s, y: 124 * s },
      equipped: { x: 236 * s, y: 85 * s },
      ammo: { x: 396 * s, y: 98 * s },
      dispatch: { x: 100 * s, y: 156 * s },
      boss: { x: width / 2, y: 204 * s },
      radio: { x: 26 * s, y: 148 * s, size: 34 * s },
    };
  }
  const bottom = height - 86 * s;
  return {
    healthPanel: { x: 24 * s, y: bottom, w: 190 * s, h: 66 * s } satisfies Panel,
    weaponPanel: { x: width - 214 * s, y: bottom, w: 190 * s, h: 66 * s } satisfies Panel,
    health: { x: 34 * s, y: bottom + 20 * s },
    fighter: { x: 35 * s, y: bottom + 9 * s },
    loadout: { x: width - 200 * s, y: bottom + 21 * s },
    score: { x: width - 200 * s, y: bottom + 48 * s },
    equipped: { x: width - 200 * s, y: bottom + 9 * s },
    ammo: { x: width - 40 * s, y: bottom + 22 * s },
    dispatch: { x: 100 * s, y: 84 * s },
    boss: { x: width / 2, y: 33 * s },
    radio: { x: 26 * s, y: 76 * s, size: 34 * s },
  };
}

function hex(color: number) {
  return `#${color.toString(16).padStart(6, "0")}`;
}

export class CombatHud {
  private readonly root: HTMLElement;
  private previous?: HudState;
  private touch = false;

  constructor(samUrl: string) {
    this.root = document.querySelector("#hud")!;
    this.root.querySelector<HTMLImageElement>("[data-radio]")!.src = samUrl;
  }

  setTouchLayout(touch: boolean) {
    this.touch = touch;
    this.root.dataset.touch = String(touch);
    this.previous = undefined;
  }

  start() {
    this.previous = undefined;
    this.root.hidden = false;
    this.root.querySelector<HTMLElement>("[data-result]")!.hidden = true;
  }

  render(state: HudState) {
    if (this.previous && (Object.keys(state) as (keyof HudState)[])
      .every((key) => this.previous?.[key] === state[key])) return;
    this.previous = state;
    this.root.querySelector("[data-health]")!.textContent = `${state.health} HP`;
    this.root.querySelector("[data-fighter]")!.textContent = state.fighter;
    this.root.querySelector("[data-weapon]")!.textContent = state.weapon.toUpperCase();
    this.root.querySelector("[data-score]")!.textContent = `${state.points} PTS   /   ${state.kills} CLEARED`;
    this.root.querySelector("[data-objective]")!.textContent = state.objective;
    this.root.querySelector("[data-dispatch]")!.textContent = state.dispatch;
    this.root.querySelector("[data-prompt]")!.textContent = state.alive ? state.prompt : "GRAHAM IS DOWN";
    this.root.querySelector("[data-boss]")!.textContent = state.boss;
    (this.root.querySelector("[data-health-bar]") as HTMLElement).style.width = `${state.health}%`;
    (this.root.querySelector("[data-health-bar]") as HTMLElement).style.background =
      state.health <= 25 ? "#e46974" : "#8cddc9";
    (this.root.querySelector("[data-weapon-panel]") as HTMLElement).style.borderTopColor = hex(state.weaponColor);
    const boss = this.root.querySelector<HTMLElement>("[data-boss-panel]")!;
    boss.hidden = !state.boss;
    (this.root.querySelector("[data-boss-bar]") as HTMLElement).style.width = `${state.bossRatio * 100}%`;
    this.root.dataset.touch = String(this.touch);
  }

  finish(won: boolean, points: number, kills: number, action: string) {
    this.root.hidden = false;
    const result = this.root.querySelector<HTMLElement>("[data-result]")!;
    result.hidden = false;
    result.querySelector("[data-result-title]")!.textContent = won ? "MEGHAN RESCUED" : "GRAHAM OVERRUN";
    const ending = won ? "Sam: I see the van. You’re both clear." : "The rescue is still ahead.";
    result.querySelector("[data-result-details]")!.textContent = `${ending}  ${points} POINTS   /   ${kills} CLEARED`;
    result.querySelector("[data-result-action]")!.textContent = action;
  }
}
