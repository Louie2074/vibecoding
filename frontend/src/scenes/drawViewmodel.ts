import type Phaser from "phaser";
import { weaponStats } from "../../../shared/weapons";

type Vertex = [number, number];

export function drawViewmodel(
  graphics: Phaser.GameObjects.Graphics,
  weapon: string,
  shotFlash: number,
  alive: boolean,
) {
  const long = weapon === "shotgun" || weapon === "rifle";
  const pistol = weapon === "pistol";
  const muzzle = long ? -78 : pistol ? -28 : -47;
  const kick = alive ? (shotFlash / 0.09) * 14 : 34;
  graphics.clear();
  graphics.setPosition(619 + kick * 0.4, 442 + kick);

  const shape = (color: number, vertices: Vertex[], outline = true) => {
    graphics.fillStyle(color);
    graphics.lineStyle(3, 0x101722);
    graphics.beginPath();
    graphics.moveTo(...vertices[0]);
    for (const vertex of vertices.slice(1)) graphics.lineTo(...vertex);
    graphics.closePath();
    graphics.fillPath();
    if (outline) graphics.strokePath();
  };

  // Sleeve and glove silhouettes frame the gun from the player's perspective.
  shape(0x344456, [[186, 132], [68, 43], [35, 57], [59, 115], [78, 135]]);
  shape(0x8998a7, [[68, 43], [81, 54], [59, 79], [47, 68]]);
  shape(0x546578, [[47, 22], [67, 39], [63, 57], [46, 67], [26, 45], [23, 26]]);
  if (long) {
    shape(0x334255, [[-39, 42], [4, 53], [60, 113], [-5, 136], [-64, 76]]);
    shape(0x566775, [[-64, 46], [-50, 21], [-27, 20], [-12, 40], [-24, 58], [-44, 63]]);
  }

  const receiver = weapon === "shotgun" ? 0xb48253 : pistol ? 0x8399ae : 0x718a9b;
  shape(0x40556b, [[muzzle, -35], [45, -12], [49, 15], [muzzle + 3, -12]]);
  shape(0xd2dee5, [[muzzle, -35], [muzzle + 12, -42], [49, -20], [45, -12]]);
  shape(receiver, [[muzzle + (long ? 29 : 9), -15], [44, 7], [42, 28], [muzzle + 15, 6]]);
  shape(0x2e4255, [[14, 19], [40, 25], [28, 64], [7, 56]]);
  if (!pistol && weapon !== "shotgun") {
    shape(0x4a6074, [[-15, 12], [5, 18], [-1, 44], [-21, 38]]);
  }
  shape(0x252e38, [[muzzle, -35], [muzzle + 13, -31], [muzzle + 13, -11], [muzzle, -15]]);
  shape(weaponStats(weapon).color, [[26, -12], [38, -9], [38, -4], [26, -7]], false);
  if (alive && shotFlash > 0) {
    shape(0xffba64, [[muzzle - 2, -24], [muzzle - 24, -17], [muzzle - 18, -29],
      [muzzle - 40, -46], [muzzle - 13, -39], [muzzle - 10, -51]], false);
    shape(0xfff0b7, [[muzzle - 2, -24], [muzzle - 19, -33], [muzzle - 10, -36]], false);
  }
}
