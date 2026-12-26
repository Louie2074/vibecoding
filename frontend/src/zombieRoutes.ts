import { CITY_MAP, tileAt } from "../../shared/cityMap.js";

import { roomAt } from "../../shared/interiors.js";
export const enemyMap = CITY_MAP.map((row, y) =>
  Array.from(row, (cell, x) => (roomAt(x, y)?.name === "SAFEHOUSE" ? "1" : cell)).join(""),
);
type Point = { x: number; y: number };
const WIDTH = CITY_MAP[0].length;
const HEIGHT = CITY_MAP.length;
const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

export function cityCell(point: Point) {
  return Math.floor(point.y) * WIDTH + Math.floor(point.x);
}

export function distancesFrom(target: Point, map = CITY_MAP) {
  const distances = new Int16Array(WIDTH * HEIGHT).fill(-1);
  const start = cityCell(target);
  const queue = [start];
  distances[start] = 0;
  for (let index = 0; index < queue.length; index++) {
    const cell = queue[index];
    const x = cell % WIDTH;
    const y = Math.floor(cell / WIDTH);
    for (const [dx, dy] of DIRECTIONS) {
      const next = cell + dx + dy * WIDTH;
      if (tileAt(x + dx, y + dy, map) === "0" && distances[next] === -1) {
        distances[next] = distances[cell] + 1;
        queue.push(next);
      }
    }
  }
  return distances;
}

export function chaseWaypoint(zombie: Point, target: Point, distances: Int16Array) {
  const cell = cityCell(zombie);
  const distance = distances[cell];
  if (distance <= 0) return target;
  const x = cell % WIDTH;
  const y = Math.floor(cell / WIDTH);
  for (const [dx, dy] of DIRECTIONS) {
    if (distances[cell + dx + dy * WIDTH] !== distance - 1) continue;
    // Line up with the middle of the opening before turning through it.
    if (dx && Math.abs(zombie.y - (y + 0.5)) > 0.04) return { x: zombie.x, y: y + 0.5 };
    if (dy && Math.abs(zombie.x - (x + 0.5)) > 0.04) return { x: x + 0.5, y: zombie.y };
    return { x: x + dx + 0.5, y: y + dy + 0.5 };
  }
  return target;
}
