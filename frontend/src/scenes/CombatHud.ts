import type Phaser from "phaser";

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

const INK = 0x111923;
const SAND = 0xeabe78;
const TEAL = 0x8cddc9;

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

export class CombatHud {
  private readonly layer: Phaser.GameObjects.Container;
  private readonly panels: Phaser.GameObjects.Graphics;
  private readonly health: Phaser.GameObjects.Text;
  private readonly fighter: Phaser.GameObjects.Text;
  private readonly loadout: Phaser.GameObjects.Text;
  private readonly score: Phaser.GameObjects.Text;
  private readonly objective: Phaser.GameObjects.Text;
  private readonly dispatch: Phaser.GameObjects.Text;
  private readonly boss: Phaser.GameObjects.Text;
  private readonly prompt: Phaser.GameObjects.Text;
  private readonly mission: Phaser.GameObjects.Text;
  private readonly equipped: Phaser.GameObjects.Text;
  private readonly ammo: Phaser.GameObjects.Text;
  private readonly radio: Phaser.GameObjects.Image;
  private readonly result: Phaser.GameObjects.Container;
  private readonly resultTitle: Phaser.GameObjects.Text;
  private readonly resultDetails: Phaser.GameObjects.Text;
  private readonly resultAction: Phaser.GameObjects.Text;
  private previous?: HudState;
  private touch = false;
  private readonly scale: number;

  constructor(scene: Phaser.Scene, private readonly width: number, private readonly height: number) {
    this.scale = width / 960;
    const s = this.scale;
    const text = (x: number, y: number, size: number, color = "#f4f7f6") =>
      scene.add.text(x, y, "", {
        color, fontSize: size * s, fontFamily: "system-ui, sans-serif", fontStyle: "bold",
      });
    const layout = combatHudLayout(width, height, false);
    this.panels = scene.add.graphics();
    this.health = text(layout.health.x, layout.health.y, 29);
    this.fighter = text(layout.fighter.x, layout.fighter.y, 11, "#b4c6c9");
    this.loadout = text(layout.loadout.x, layout.loadout.y, 24);
    this.score = text(layout.score.x, layout.score.y, 12, "#eabe78");
    this.objective = text(35 * s, 43 * s, 15);
    this.dispatch = text(layout.dispatch.x, layout.dispatch.y, 14, "#d5ece6")
      .setWordWrapWidth(width - 280 * s)
      .setStroke("#111923", 4 * s);
    this.boss = text(layout.boss.x, layout.boss.y, 15, "#ffdce4").setOrigin(0.5);
    this.prompt = text(width / 2, height * 0.63, 15)
      .setOrigin(0.5).setStroke("#111923", 5 * s);
    this.mission = text(35 * s, 26 * s, 11, "#eabe78").setText("OPERATION 01   /   MEGHAN");
    this.equipped = text(layout.equipped.x, layout.equipped.y, 11, "#b4c6c9").setText("EQUIPPED");
    this.ammo = text(layout.ammo.x, layout.ammo.y, 23, "#b4c6c9").setText("∞").setOrigin(1, 0);
    this.radio = scene.add.image(layout.radio.x, layout.radio.y, "sam").setOrigin(0, 0);
    this.fitRadio(layout.radio.size);
    this.layer = scene.add.container(0, 0, [
      this.panels, this.health, this.fighter, this.loadout, this.score, this.objective,
      this.boss, this.radio, this.dispatch, this.prompt, this.mission, this.equipped, this.ammo,
    ]).setDepth(11).setVisible(false);

    const backdrop = scene.add.rectangle(width / 2, height / 2, width, height, INK, 0.66);
    const sheet = scene.add.rectangle(width / 2, height / 2, 460 * s, 222 * s, INK, 0.97)
      .setStrokeStyle(1, TEAL, 0.6);
    const accent = scene.add.rectangle(width / 2, height / 2 - 110 * s, 460 * s, 4 * s, TEAL);
    const tag = text(width / 2, height / 2 - 76 * s, 14, "#eabe78")
      .setText("OPERATION 01   /   DEBRIEF").setOrigin(0.5);
    this.resultTitle = text(width / 2, height / 2 - 16 * s, 37).setOrigin(0.5);
    this.resultDetails = text(width / 2, height / 2 + 31 * s, 16, "#b4c6c9")
      .setAlign("center").setLineSpacing(5 * s).setOrigin(0.5);
    this.resultAction = text(width / 2, height / 2 + 79 * s, 14, "#8cddc9").setOrigin(0.5);
    this.result = scene.add.container(0, 0, [
      backdrop, sheet, accent, tag, this.resultTitle, this.resultDetails, this.resultAction,
    ]).setDepth(12).setVisible(false);
  }

  setTouchLayout(touch: boolean) {
    if (this.touch === touch) return;
    this.touch = touch;
    this.previous = undefined;
    this.applyLayout();
  }

  start() {
    this.previous = undefined;
    this.layer.setVisible(true);
    this.result.setVisible(false);
  }

  private applyLayout() {
    const layout = combatHudLayout(this.width, this.height, this.touch);
    this.health.setPosition(layout.health.x, layout.health.y);
    this.fighter.setPosition(layout.fighter.x, layout.fighter.y);
    this.loadout.setPosition(layout.loadout.x, layout.loadout.y);
    this.score.setPosition(layout.score.x, layout.score.y);
    this.equipped.setPosition(layout.equipped.x, layout.equipped.y);
    this.ammo.setPosition(layout.ammo.x, layout.ammo.y);
    this.dispatch.setPosition(layout.dispatch.x, layout.dispatch.y);
    this.boss.setPosition(layout.boss.x, layout.boss.y);
    this.radio.setPosition(layout.radio.x, layout.radio.y);
    this.fitRadio(layout.radio.size);
  }

  private fitRadio(size: number) {
    const width = this.radio.width || size;
    const height = this.radio.height || size;
    this.radio.setScale(size / width, size / height);
  }

  render(state: HudState) {
    if (this.previous && (Object.keys(state) as (keyof HudState)[])
      .every((key) => this.previous?.[key] === state[key])) return;
    this.previous = state;
    this.health.setText(`${state.health} HP`);
    this.fighter.setText(state.fighter);
    this.loadout.setText(state.weapon.toUpperCase());
    this.score.setText(`${state.points} PTS   /   ${state.kills} CLEARED`);
    this.objective.setText(state.objective);
    this.dispatch.setText(state.dispatch);
    this.prompt.setText(state.alive ? state.prompt : "GRAHAM IS DOWN");
    this.boss.setText(state.boss);

    const g = this.panels.clear();
    const s = this.scale;
    const layout = combatHudLayout(this.width, this.height, this.touch);
    g.fillStyle(INK, 0.92);
    g.fillRect(24 * s, 18 * s, 304 * s, 51 * s);
    g.fillRect(layout.radio.x - 3 * s, layout.radio.y - 3 * s, layout.radio.size + 6 * s, layout.radio.size + 6 * s);
    g.fillRect(layout.healthPanel.x, layout.healthPanel.y, layout.healthPanel.w, layout.healthPanel.h);
    g.fillRect(layout.weaponPanel.x, layout.weaponPanel.y, layout.weaponPanel.w, layout.weaponPanel.h);
    g.fillStyle(SAND).fillRect(24 * s, 18 * s, 3 * s, 51 * s);
    g.fillStyle(state.weaponColor).fillRect(layout.weaponPanel.x, layout.weaponPanel.y, layout.weaponPanel.w, 3 * s);
    g.fillStyle(0x3b4a56).fillRect(layout.healthPanel.x + 10 * s, layout.healthPanel.y + 57 * s, 168 * s, 4 * s);
    g.fillStyle(state.health <= 25 ? 0xe46974 : TEAL)
      .fillRect(layout.healthPanel.x + 10 * s, layout.healthPanel.y + 57 * s, 168 * s * state.health / 100, 4 * s);
    if (state.boss) {
      const x = this.width / 2 - 123 * s;
      const y = this.touch ? 192 * s : 18 * s;
      g.fillStyle(INK, 0.94).fillRect(x, y, 246 * s, 39 * s);
      g.fillStyle(0x513a48).fillRect(x + 8 * s, y + 30 * s, 230 * s, 4 * s);
      g.fillStyle(0xfb688a).fillRect(x + 8 * s, y + 30 * s, 230 * s * state.bossRatio, 4 * s);
    }
  }

  finish(won: boolean, points: number, kills: number, action: string) {
    this.layer.setVisible(false);
    this.resultTitle.setText(won ? "MEGHAN RESCUED" : "GRAHAM OVERRUN");
    const ending = won ? "Sam: I see the van. You’re both clear." : "The rescue is still ahead.";
    this.resultDetails.setText(`${ending}\n${points} POINTS   /   ${kills} CLEARED`);
    this.resultAction.setText(action);
    this.result.setVisible(true);
  }
}
