import type Phaser from "phaser";
// Phaser's SVG loader expects a URL or base64, not Vite's inline escaped SVG.
import pistol from "../assets/pistol.svg?no-inline";
import shotgun from "../assets/shotgun.svg?no-inline";
import carbine from "../assets/carbine.svg?no-inline";

const TEXTURES = { pistol, shotgun, carbine };

export class WeaponViewmodel {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly flash: Phaser.GameObjects.Graphics;

  static preload(scene: Phaser.Scene) {
    for (const [id, url] of Object.entries(TEXTURES)) {
      scene.load.svg(`gun-${id}`, url);
    }
  }

  constructor(scene: Phaser.Scene, private readonly viewScale = 1) {
    this.sprite = scene.add.image(0, 0, "gun-pistol").setOrigin(0).setDepth(8);
    this.flash = scene.add.graphics().setDepth(9);
    this.setVisible(false);
  }

  setVisible(visible: boolean) {
    this.sprite.setVisible(visible);
    this.flash.setVisible(visible);
  }

  draw(weapon: string, shotFlash: number, alive: boolean) {
    const id = weapon === "shotgun" ? "shotgun" :
      weapon === "rifle" || weapon === "smg" ? "carbine" : "pistol";
    const view = this.viewScale;
    const kick = (alive ? (shotFlash / 0.09) * 13 : 40) * view;
    const x = 493 * view + kick * 0.45;
    const y = 320 * view + kick;
    const scale = (weapon === "smg" ? 0.86 : 1) * view;
    if (this.sprite.texture.key !== `gun-${id}`) this.sprite.setTexture(`gun-${id}`);
    this.sprite.setPosition(x, y + 220 * view * (1 - scale / view)).setScale(scale);
    this.sprite.setTint(weapon === "smg" ? 0xe3d9bc : 0xffffff);
    this.flash.clear();
    if (alive && shotFlash > 0) {
      const mx = x + (id === "pistol" ? 91 : id === "shotgun" ? 51 : 66) * scale;
      const my = this.sprite.y + (id === "pistol" ? 53 : id === "shotgun" ? 48 : 54) * scale;
      this.flash.fillStyle(0xffb151, 0.9).fillTriangle(mx, my, mx - 40 * view, my - 23 * view, mx - 21 * view, my + 7 * view);
      this.flash.fillStyle(0xffedb8).fillTriangle(mx, my, mx - 26 * view, my - 11 * view, mx - 15 * view, my + 4 * view);
    }
  }
}
