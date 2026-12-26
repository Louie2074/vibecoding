import { MAX_HEALTH } from "../rules";
type HudState = {
  health: number;
  armor: number;
  stamina: number;
  sector: string;
  ammo: string;
  alive: boolean;
  bloodPoints: number;
  weapon: string;
  holstered: string;
  weaponColor: number;
  points: number;
  kills: number;
  dispatch: string;
  objective: string;
  boss: string;
  bossMax: number;
  bossRatio: number;
  prompt: string;
};

type Panel = { x: number; y: number; w: number; h: number };

export function combatHudLayout(width: number, height: number, touch: boolean) {
  const s = Math.max(1, width / 960);
  if (touch) {
    const compact = width < 720 || height < 480;
    const left = compact ? 12 : 24;
    const top = compact ? (width < 500 ? 92 : 78) : 76;
    const panelW = compact ? Math.min(168, Math.floor((width - 36) / 2)) : 190;
    const panelH = compact ? 74 : 78;
    const gap = compact ? 8 : 12;
    const minimapW = compact ? 92 : 160;
    const minimapH = compact ? 74 : 130;
    const missionW = Math.min(compact ? 210 : 280, width - minimapW - left - 16);
    return {
      healthPanel: { x: left, y: top, w: panelW, h: panelH } satisfies Panel,
      weaponPanel: { x: left + panelW + gap, y: top, w: panelW, h: panelH } satisfies Panel,
      health: { x: left + 10, y: top + 20 },
      fighter: { x: left + 11, y: top + 9 },
      loadout: { x: left + panelW + gap + 10, y: top + 21 },
      score: { x: left + panelW + gap + 10, y: top + 48 },
      equipped: { x: left + panelW + gap + 10, y: top + 9 },
      ammo: { x: left + panelW + gap + panelW - 20, y: top + 22 },
      dispatch: { x: left + 76, y: top + panelH + 14 },
      boss: { x: width / 2, y: top + panelH + 48 },
      radio: { x: left + 2, y: top + panelH + 8, size: compact ? 28 : 34 },
      minimap: {
        x: width - minimapW - (compact ? 10 : 16),
        y: compact ? 10 : 16,
        w: minimapW,
        h: minimapH,
      } satisfies Panel,
      mission: { x: left, y: compact ? 10 : 18, w: missionW, h: 52 } satisfies Panel,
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
    minimap: { x: width - 176 * s, y: 16 * s, w: 160 * s, h: 130 * s } satisfies Panel,
    mission: { x: 24 * s, y: 18 * s, w: 280 * s, h: 52 * s } satisfies Panel,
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

  private layoutKey = "";
  layout(width: number, height: number) {
    const key = width + "-" + height + "-" + this.touch;
    if (this.layoutKey === key) return;
    this.layoutKey = key;
    const layout = combatHudLayout(width, height, this.touch);
    const place = (selector: string, panel: Panel) => {
      const element = this.root.querySelector<HTMLElement>(selector);
      if (!element) return;
      element.style.left = `${panel.x}px`;
      element.style.top = `${panel.y}px`;
      element.style.width = `${panel.w}px`;
      element.style.right = "auto";
      element.style.bottom = "auto";
      if (selector === "#minimap") element.style.height = `${panel.h}px`;
    };
    place(".hud-boss", layout.mission);
    place(".hud-mission", layout.mission);
    place(".hud-health", layout.healthPanel);
    place(".hud-weapon", layout.weaponPanel);
    place("#minimap", layout.minimap);
    const map = layout.minimap,
      guideWidth = Math.max(132, map.w);
    place("#shop-guide", { x: map.x + map.w - guideWidth, y: map.y + map.h + 4, w: guideWidth, h: 0 });
    const radio = this.root.querySelector<HTMLElement>(".hud-radio");
    if (radio) {
      radio.style.top = `${layout.radio.y}px`;
      radio.style.left = `${layout.radio.x}px`;
      radio.style.maxWidth = `${this.touch ? Math.min(340, Math.max(160, width * 0.42)) : Math.max(180, width - layout.radio.x - 220)}px`;
    }
  }

  start() {
    this.previous = undefined;
    this.root.hidden = false;
    this.root.querySelector<HTMLElement>("[data-result]")!.hidden = true;
  }

  render(state: HudState) {
    if (
      this.previous &&
      (Object.keys(state) as (keyof HudState)[]).every((key) => this.previous?.[key] === state[key])
    )
      return;
    this.previous = state;
    this.root.querySelector(".hud-mission .hud-kicker")!.textContent = state.sector;
    this.root.querySelector("#armor")!.textContent = state.armor ? "+" + state.armor + " ARM" : "";
    this.root.querySelector<HTMLElement>(".stamina i")!.style.width = state.stamina + "%";
    this.root.querySelector("#readout")!.textContent = state.ammo;
    this.root.dataset.battle = state.boss.split(" ")[0];

    this.root.querySelector("[data-health]")!.textContent = `${state.health} HP`;
    this.root.querySelector("#blood-total")!.textContent = String(state.bloodPoints);
    this.root.querySelector("[data-weapon]")!.textContent = state.weapon.toUpperCase();
    this.root.querySelector("[data-holstered]")!.textContent = state.holstered
      ? `↔  ${state.holstered.toUpperCase()}`
      : "";
    this.root.querySelector("[data-score]")!.textContent = `${state.points} PTS`;
    this.root.querySelector("[data-objective]")!.textContent = state.objective;
    this.root.querySelector("[data-dispatch]")!.textContent = state.dispatch;
    this.root.querySelector<HTMLElement>(".hud-prompt")!.hidden = !state.alive || !state.prompt;
    this.root.querySelector("[data-prompt]")!.textContent = state.prompt;
    this.root.querySelector("[data-boss]")!.textContent = state.boss;
    (this.root.querySelector("[data-health-bar]") as HTMLElement).style.width = `${100 * state.health / MAX_HEALTH}%`;
    (this.root.querySelector("[data-health-bar]") as HTMLElement).style.background =
      state.health <= 25 ? "#e46974" : "#8cddc9";
    (this.root.querySelector("[data-weapon-panel]") as HTMLElement).style.borderTopColor = hex(state.weaponColor);
    const boss = this.root.querySelector<HTMLElement>("[data-boss-panel]")!;
    boss.hidden = !state.boss;
    if (this.root.dataset.battle === "SIREN") {
      boss.style.setProperty("--chunk", (800 / state.bossMax) + "%");
    }
    (this.root.querySelector("[data-boss-bar]") as HTMLElement).style.width = `${state.bossRatio * 100}%`;
    this.root.dataset.touch = String(this.touch);
  }

  finish(won: boolean, points: number, kills: number, action: string) {
    this.root.hidden = false;
    const result = this.root.querySelector<HTMLElement>("[data-result]")!;
    result.hidden = false;
    result.querySelector("[data-result-title]")!.textContent = won ? "MEGHAN RESCUED" : "GRAHAM OVERRUN";
    const ending = won ? "Sam: I see the van. You’re both clear." : "The rescue is still ahead.";
    result.querySelector("[data-result-details]")!.textContent =
      `${ending}  ${points} POINTS   /   ${kills} CLEARED`;
    result.querySelector("[data-result-action]")!.textContent = action;
  }
}
