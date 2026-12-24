export const OLD_MAP = [
  "1111111111111111",
  "1000000000000001",
  "1002200000330001",
  "1002200000330001",
  "1000000000000001",
  "1000001100000001",
  "1000001100000001",
  "1000000000000001",
  "1003300000220001",
  "1003300000220001",
  "1000000000000001",
  "1000000110000001",
  "1000000110000001",
  "1000000000000001",
  "1000000000000001",
  "1111111111111111",
];

export const CITY_LAYOUT_VERSION = 2;
const WIDTH = 32;
const HEIGHT = 28;

// Coordinates are tile edges; the outer rim encloses a grid of city blocks.
const BUILDINGS = [
  [3, 2, 6, 6, "2"], [2, 10, 6, 14, "3"], [2, 18, 6, 23, "4"],
  [10, 2, 15, 6, "4"], [10, 10, 14, 13, "2"], [11, 19, 15, 22, "3"],
  [19, 2, 24, 6, "3"], [19, 10, 24, 14, "4"], [20, 18, 24, 23, "2"],
  [27, 2, 30, 6, "2"], [27, 10, 30, 14, "3"], [27, 19, 30, 23, "4"],
] as const;

export const CITY_MAP = Array.from({ length: HEIGHT }, (_, y) =>
  Array.from({ length: WIDTH }, (_, x) => {
    if (!x || !y || x === WIDTH - 1 || y === HEIGHT - 1) return "1";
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
  { x: 11, y: 20, dx: -1, dy: 0 },
  { x: 27, y: 11, dx: -1, dy: 0 },
  { x: 20, y: 20, dx: -1, dy: 0 },
] as const;

export function mapForVersion(version?: number) {
  return version === CITY_LAYOUT_VERSION ? CITY_MAP : OLD_MAP;
}

type Point = { x: number; y: number };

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
