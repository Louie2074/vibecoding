import { roomAt } from "./interiors.js";
export const CITY_WIDTH = 64;
export const CITY_HEIGHT = 52;

const BLOCK_COLS = [[2, 6], [10, 15], [19, 24], [28, 33], [37, 42], [46, 51], [55, 62]] as const;
const BLOCK_ROWS = [[2, 6], [10, 14], [18, 23], [27, 32], [36, 41], [45, 50]] as const;
const BLOCK_TILES = ["2", "3", "4"] as const;

export const STREETS = {
  horizontal: [[6, 10], [14, 18], [23, 27], [32, 36], [41, 45]],
  vertical: [[6, 10], [15, 19], [24, 28], [33, 37], [42, 46], [51, 55]],
} as const;

export const PARK = { left: 10, top: 18, right: 15, bottom: 23 } as const;

// Coordinates are tile edges; the outer rim encloses a grid of city blocks.
export const BUILDINGS = BLOCK_ROWS.flatMap((row, rowIndex) =>
  BLOCK_COLS.flatMap((col, colIndex) => {
    if (col[0] === PARK.left && row[0] === PARK.top) return [];
    return [[col[0], row[0], col[1], row[1], BLOCK_TILES[(rowIndex + colIndex) % 3]] as const];
  }),
);

export const CITY_MAP = Array.from({ length: CITY_HEIGHT }, (_, y) =>
  Array.from({ length: CITY_WIDTH }, (_, x) => {
    if (!x || !y || x === CITY_WIDTH - 1 || y === CITY_HEIGHT - 1) return "1";
    const room = roomAt(x, y);
    if (room && !room.walls.some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)) return "0";
    return BUILDINGS.find(([left, top, right, bottom]) =>
      x >= left && x < right && y >= top && y < bottom,
    )?.[4] ?? "0";
  }).join(""),
);

// A wall tile and its adjacent exit direction toward the street.
export const ZOMBIE_GATES = [
  { x: 12, y: 5, dx: 0, dy: 1 },
  { x: 5, y: 4, dx: 1, dy: 0 },
  { x: 19, y: 11, dx: -1, dy: 0 },
  { x: 4, y: 18, dx: 0, dy: -1 },
  { x: 19, y: 20, dx: -1, dy: 0 },
  { x: 28, y: 11, dx: -1, dy: 0 },
  { x: 32, y: 20, dx: 1, dy: 0 },
  { x: 37, y: 28, dx: -1, dy: 0 },
  { x: 46, y: 12, dx: -1, dy: 0 },
  { x: 50, y: 29, dx: 1, dy: 0 },
  { x: 29, y: 40, dx: 0, dy: 1 },
  { x: 39, y: 36, dx: 0, dy: -1 },
  { x: 55, y: 20, dx: -1, dy: 0 },
  { x: 20, y: 45, dx: 0, dy: -1 },
] as const;

type Point = { x: number; y: number };

export function streetKind(x: number, y: number) {
  const horizontal = STREETS.horizontal.some(([start, end]) => y >= start && y < end);
  const vertical = STREETS.vertical.some(([start, end]) => x >= start && x < end);
  if (!horizontal && !vertical) {
    return x >= PARK.left && x < PARK.right && y >= PARK.top && y < PARK.bottom ? "park" : "paving";
  }
  return "asphalt";
}

export function tileAt(x: number, y: number, map = CITY_MAP) {
  return map[Math.floor(y)]?.[Math.floor(x)] ?? "1";
}

export function raycast(x: number, y: number, angle: number, limit = 45, map = CITY_MAP) {
  let cellX = Math.floor(x);
  let cellY = Math.floor(y);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const stepX = dx < 0 ? -1 : 1;
  const stepY = dy < 0 ? -1 : 1;
  const intervalX = 1 / Math.abs(dx);
  const intervalY = 1 / Math.abs(dy);
  let nextX = dx === 0 ? Infinity : (stepX < 0 ? x - cellX : cellX + 1 - x) * intervalX;
  let nextY = dy === 0 ? Infinity : (stepY < 0 ? y - cellY : cellY + 1 - y) * intervalY;

  while (true) {
    const distance = Math.min(nextX, nextY);
    const hitVertical = nextX < nextY;
    if (distance > limit) return { distance: limit, tile: "0", along: 0, hitVertical, cellX, cellY };
    if (hitVertical) {
      cellX += stepX;
      nextX += intervalX;
    } else {
      cellY += stepY;
      nextY += intervalY;
    }
    const tile = tileAt(cellX, cellY, map);
    if (tile !== "0") {
      const along = hitVertical ? y + dy * distance : x + dx * distance;
      return { distance, tile, along, hitVertical, cellX, cellY };
    }
  }
}

export function hasLineOfSight(from: Point, to: Point, map = CITY_MAP) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return raycast(from.x, from.y, Math.atan2(dy, dx), Math.hypot(dx, dy), map).tile === "0";
}

// Keep the whole actor off walls, including when sliding past a corner.
export function moveInCity(actor: Point, dx: number, dy: number, map = CITY_MAP) {
  const radius = 0.18;
  const fits = (x: number, y: number) =>
    tileAt(x - radius, y - radius, map) === "0" &&
    tileAt(x - radius, y + radius, map) === "0" &&
    tileAt(x + radius, y - radius, map) === "0" &&
    tileAt(x + radius, y + radius, map) === "0";
  if (dx && fits(actor.x + dx, actor.y)) actor.x += dx;
  if (dy && fits(actor.x, actor.y + dy)) actor.y += dy;
}
