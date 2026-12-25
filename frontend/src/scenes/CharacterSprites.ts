import Phaser from "phaser";
import graham from "../assets/characters/graham.png";
import meghan from "../assets/characters/meghan.png";
import ben from "../assets/characters/ben.png";
import doug from "../assets/characters/doug.png";
import louis from "../assets/characters/louis.png";
import aiden from "../assets/characters/aiden.png";
import sam from "../assets/characters/sam.png";
import epstein from "../assets/characters/epstein.png";
import zombieA from "../assets/characters/zombie-a.png";
import zombieB from "../assets/characters/zombie-b.png";
import zombieC from "../assets/characters/zombie-c.png";

export const CHARACTER_TEXTURES = {
  graham,
  meghan,
  ben,
  doug,
  louis,
  aiden,
  sam,
  epstein,
  "zombie-a": zombieA,
  "zombie-b": zombieB,
  "zombie-c": zombieC,
} as const;

export type CharacterTexture = keyof typeof CHARACTER_TEXTURES;

const ZOMBIE_TEXTURES: CharacterTexture[] = ["zombie-a", "zombie-b", "zombie-c"];

export function zombieTexture(id: string): CharacterTexture {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash + id.charCodeAt(i) * (i + 1)) % 997;
  return ZOMBIE_TEXTURES[hash % ZOMBIE_TEXTURES.length];
}

export class BillboardLayer {
  private readonly sprites: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly depth: number) {}

  static preload(scene: Phaser.Scene) {
    for (const [key, url] of Object.entries(CHARACTER_TEXTURES)) {
      scene.load.image(key, url);
    }
  }

  setVisible(visible: boolean) {
    for (const sprite of this.sprites) sprite.setVisible(visible && sprite.getData("active") === true);
  }

  begin() {
    this.used = 0;
    for (const sprite of this.sprites) {
      sprite.setData("active", false);
      sprite.setVisible(false);
    }
  }

  draw(texture: CharacterTexture, x: number, groundY: number, height: number, distance: number) {
    const sprite = this.sprites[this.used] ?? this.scene.add.image(0, 0, texture)
      .setOrigin(0.5, 1)
      .setDepth(this.depth);
    this.sprites[this.used] = sprite;
    this.used += 1;
    if (sprite.texture.key !== texture) sprite.setTexture(texture);
    const scale = height / sprite.height;
    const shade = Math.round(255 * Math.max(0.58, 1 - distance / 46));
    sprite.setData("active", true);
    sprite.setVisible(true);
    sprite.setPosition(x, groundY);
    sprite.setScale(scale);
    sprite.setTint(Phaser.Display.Color.GetColor(shade, shade, shade));
  }
}
