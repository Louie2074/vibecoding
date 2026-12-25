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
  private readonly result: Phaser.GameObjects.Container;
  private readonly resultTitle: Phaser.GameObjects.Text;
  private readonly resultDetails: Phaser.GameObjects.Text;
  private readonly resultAction: Phaser.GameObjects.Text;
  private previous?: HudState;

  constructor(scene: Phaser.Scene, private readonly width: number, private readonly height: number) {
    const text = (x: number, y: number, size: number, color = "#f4f7f6") =>
      scene.add.text(x, y, "", {
        color, fontSize: size, fontFamily: "system-ui, sans-serif", fontStyle: "bold",
      });
    const bottom = height - 86;
    this.panels = scene.add.graphics();
    this.health = text(34, bottom + 20, 29);
    this.fighter = text(35, bottom + 9, 11, "#b4c6c9");
    this.loadout = text(width - 200, bottom + 21, 24);
    this.score = text(width - 200, bottom + 48, 12, "#eabe78");
    this.objective = text(35, 43, 15);
    this.dispatch = text(35, 81, 14, "#d5ece6")
      .setWordWrapWidth(width - 215)
      .setStroke("#111923", 4);
    this.boss = text(width / 2, 33, 15, "#ffdce4").setOrigin(0.5);
    this.prompt = text(width / 2, height * 0.63, 15)
      .setOrigin(0.5).setStroke("#111923", 5);
    const mission = text(35, 26, 11, "#eabe78").setText("OPERATION 01   /   MEGHAN");
    const equipped = text(width - 200, bottom + 9, 11, "#b4c6c9").setText("EQUIPPED");
    const ammo = text(width - 40, bottom + 22, 23, "#b4c6c9").setText("∞").setOrigin(1, 0);
    this.layer = scene.add.container(0, 0, [
      this.panels, this.health, this.fighter, this.loadout, this.score, this.objective,
      this.boss, this.dispatch, this.prompt, mission, equipped, ammo,
    ]).setDepth(11).setVisible(false);

    const backdrop = scene.add.rectangle(width / 2, height / 2, width, height, INK, 0.66);
    const sheet = scene.add.rectangle(width / 2, height / 2, 460, 222, INK, 0.97)
      .setStrokeStyle(1, TEAL, 0.6);
    const accent = scene.add.rectangle(width / 2, height / 2 - 110, 460, 4, TEAL);
    const tag = text(width / 2, height / 2 - 76, 14, "#eabe78")
      .setText("OPERATION 01   /   DEBRIEF").setOrigin(0.5);
    this.resultTitle = text(width / 2, height / 2 - 16, 37).setOrigin(0.5);
    this.resultDetails = text(width / 2, height / 2 + 31, 16, "#b4c6c9")
      .setAlign("center").setLineSpacing(5).setOrigin(0.5);
    this.resultAction = text(width / 2, height / 2 + 79, 14, "#8cddc9").setOrigin(0.5);
    this.result = scene.add.container(0, 0, [
      backdrop, sheet, accent, tag, this.resultTitle, this.resultDetails, this.resultAction,
    ]).setDepth(12).setVisible(false);
  }

  start() {
    this.previous = undefined;
    this.layer.setVisible(true);
    this.result.setVisible(false);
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
    const bottom = this.height - 86;
    const right = this.width - 214;
    g.fillStyle(INK, 0.92);
    g.fillRect(24, 18, 304, 51);
    g.fillRect(24, bottom, 190, 66);
    g.fillRect(right, bottom, 190, 66);
    g.fillStyle(SAND).fillRect(24, 18, 3, 51);
    g.fillStyle(state.weaponColor).fillRect(right, bottom, 190, 3);
    g.fillStyle(0x3b4a56).fillRect(34, bottom + 57, 168, 4);
    g.fillStyle(state.health <= 25 ? 0xe46974 : TEAL)
      .fillRect(34, bottom + 57, 168 * state.health / 100, 4);
    if (state.boss) {
      const x = this.width / 2 - 123;
      g.fillStyle(INK, 0.94).fillRect(x, 18, 246, 39);
      g.fillStyle(0x513a48).fillRect(x + 8, 48, 230, 4);
      g.fillStyle(0xfb688a).fillRect(x + 8, 48, 230 * state.bossRatio, 4);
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
