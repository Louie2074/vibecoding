import type Phaser from "phaser";
import { CITY_MAP, ZOMBIE_GATES } from "../../../shared/cityMap";
import type { Pose } from "./smoothPose";
import { jumpHeight } from "../../../shared/movement";

const ASPHALT = 0x666d71;
const PAVING = 0xa9a49a;
const PARK = 0x829c6e;
const LANE = 0xddba65;
const CROSSING = 0xe0d9c8;

function streetColor(x: number, y: number) {
  const horizontal = (y >= 6 && y < 10) || (y >= 14 && y < 18) || (y >= 23 && y < 27);
  const vertical = (x >= 6 && x < 10) || (x >= 15 && x < 19) || (x >= 24 && x < 27);
  if (!horizontal && !vertical) {
    return x >= 10 && x < 15 && y >= 18 && y < 23 ? PARK : PAVING;
  }
  const across = horizontal ? y : x;
  const down = horizontal ? x : y;
  const edge = across - Math.floor(across);
  if (horizontal && vertical) {
    const entry = y - Math.floor(y);
    if ((Math.floor(y) === 6 || Math.floor(y) === 14 || Math.floor(y) === 23) &&
        entry > 0.42 && entry < 0.64 && (x * 4) % 1 < 0.57) return CROSSING;
  } else {
    const center = Math.round(across);
    const lane = center === 8 || center === 25 || center === (horizontal ? 16 : 17);
    if (lane && (edge < 0.07 || edge > 0.93) && down % 2 < 1) return LANE;
  }
  return ASPHALT;
}

export function drawStreet(
  graphics: Phaser.GameObjects.Graphics,
  camera: Pose, width: number, height: number, fov: number, expanded: boolean,
) {
  const horizon = height / 2;
  graphics.fillStyle(ASPHALT);
  graphics.fillRect(0, horizon, width, horizon);
  if (!expanded) return;

  // Project short pavement spans onto the ground, then draw walls over them.
  const stride = 8;
  const eye = height * 0.82 * (0.5 + jumpHeight(camera.airTime));
  const cos = Math.cos(camera.angle);
  const sin = Math.sin(camera.angle);
  const spread = Math.tan(fov / 2);
  for (let row = horizon + 14; row < height; row += 4) {
    const depth = eye / (row + 2 - horizon);
    let runColor = -1;
    let start = 0;
    for (let x = 0; x <= width; x += stride) {
      const side = (2 * (x + stride / 2) / width - 1) * spread * depth;
      const color = x === width ? -1 : streetColor(
        camera.x + cos * depth - sin * side, camera.y + sin * depth + cos * side,
      );
      if (color === runColor) continue;
      if (runColor >= 0 && runColor !== ASPHALT) {
        graphics.fillStyle(runColor);
        graphics.fillRect(start, row, x - start, 4);
      }
      runColor = color;
      start = x;
    }
  }
}

export const MINIMAP_SCALE = 4;

export function drawCityMinimap(graphics: Phaser.GameObjects.Graphics) {
  const size = MINIMAP_SCALE;
  graphics.fillStyle(0x192332, 0.94);
  graphics.fillRoundedRect(-6, -6, CITY_MAP[0].length * size + 12, CITY_MAP.length * size + 12, 5);
  CITY_MAP.forEach((row, y) => {
    let color = -1;
    let start = 0;
    for (let x = 0; x <= row.length; x++) {
      const next = x === row.length ? -1 :
        row[x] === "0" ? streetColor(x + 0.5, y + 0.5) : 0x394858;
      if (next === color) continue;
      if (color >= 0) graphics.fillStyle(color).fillRect(start * size, y * size, (x - start) * size, size);
      color = next;
      start = x;
    }
  });
  graphics.fillStyle(0xea8954);
  for (const gate of ZOMBIE_GATES) {
    graphics.fillRect(gate.x * size, gate.y * size, size, size);
  }
}
