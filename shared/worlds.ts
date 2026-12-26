import { CITY_MAP, BUILDINGS, ZOMBIE_GATES, CITY_WIDTH, CITY_HEIGHT } from "./cityMap.js";
import { venues } from "./interiors.js";

type Block = readonly [number, number, number, number, string];
type Gate = { x: number; y: number; dx: number; dy: number };
export const shop = venues.find((v) => v.name === "SAFEHOUSE")!;
function world(
  name: string,
  rooms: typeof venues,
  blocks: readonly Block[],
  gates: readonly Gate[],
  grid: string[],
) {
  const enemies = grid.map((row, y) =>
    y >= shop.y && y < shop.bottom
      ? row.slice(0, shop.x) + "1".repeat(shop.right - shop.x) + row.slice(shop.right)
      : row,
  );
  return { name, rooms, blocks, gates, grid, enemies };
}
function layout(name: string, names: string[], blocks: Block[], doors: number[][]) {
  const rooms = venues.filter((v) => v === shop || names.includes(v.name));
  const rows = Array.from({ length: CITY_HEIGHT }, (_, y) =>
    Array.from({ length: CITY_WIDTH }, (_, x) =>
      x * y === 0 || x === CITY_WIDTH - 1 || y === CITY_HEIGHT - 1 ? "1" : ("0" as string),
    ),
  );
  function fill(x: number, y: number, right: number, bottom: number, tile: string) {
    for (let j = y; j < bottom; j++) rows[j].fill(tile, x, right);
  }
  for (const block of blocks) fill(...block);
  for (const room of rooms) {
    blocks.push([room.x, room.y, room.right, room.bottom, "3"]);
    for (const [x, y, w, h] of room.walls) fill(x, y, x + w, y + h, "3");
  }
  return world(
    name,
    rooms,
    blocks,
    doors.map(([x, y, dx, dy]) => ({ x, y, dx, dy })),
    rows.map((r) => r.join("")),
  );
}
// Stall rows flank a broad north-south bazaar. The east side opens onto a freight yard.
const market = layout(
  "South Market",
  ["MARKET", "FUEL STOP", "HOSPITAL"],
  [
    [2, 3, 14, 6, "2"],
    [31, 2, 43, 9, "2"],
    [49, 2, 61, 15, "3"],
    [2, 13, 6, 20, "5"],
    [11, 12, 16, 15, "5"],
    [11, 18, 16, 21, "5"],
    [2, 25, 6, 29, "5"],
    [2, 33, 6, 37, "5"],
    [11, 35, 16, 38, "5"],
    [19, 12, 23, 22, "2"],
    [27, 12, 32, 16, "5"],
    [27, 19, 32, 22, "5"],
    [28, 27, 32, 33, "5"],
    [19, 36, 32, 39, "5"],
    [36, 14, 42, 31, "3"],
    [47, 19, 58, 22, "5"],
    [54, 26, 61, 39, "2"],
    [36, 36, 48, 41, "2"],
    [3, 43, 23, 49, "3"],
    [30, 45, 60, 49, "2"],
  ],
  [
    [5, 16, 1, 0],
    [11, 19, -1, 0],
    [5, 26, 1, 0],
    [5, 34, 1, 0],
    [12, 35, 0, -1],
    [19, 20, -1, 0],
    [22, 36, 0, -1],
    [27, 21, -1, 0],
    [36, 26, -1, 0],
    [47, 21, 0, 1],
    [54, 32, -1, 0],
    [41, 40, 0, 1],
    [12, 43, 0, -1],
  ],
);
// Concentric blast walls and offset openings lead out of the command courtyard.
const fort = layout(
  "Citadel",
  ["BUNKER", "RADIO", "CHECKPOINT"],
  [
    [3, 3, 20, 6, "6"],
    [29, 3, 59, 6, "6"],
    [3, 10, 6, 22, "6"],
    [3, 29, 6, 43, "6"],
    [10, 11, 18, 14, "6"],
    [10, 14, 13, 21, "6"],
    [19, 20, 25, 23, "6"],
    [29, 11, 32, 23, "6"],
    [32, 11, 45, 14, "6"],
    [18, 28, 30, 31, "6"],
    [34, 26, 47, 29, "6"],
    [35, 33, 38, 42, "6"],
    [42, 35, 50, 42, "4"],
    [49, 10, 53, 24, "6"],
    [54, 29, 58, 46, "6"],
    [8, 45, 28, 48, "6"],
    [34, 45, 51, 48, "6"],
  ],
  [
    [12, 15, 1, 0],
    [19, 20, 0, -1],
    [29, 17, -1, 0],
    [18, 29, -1, 0],
    [5, 31, 1, 0],
    [5, 20, 1, 0],
    [30, 22, 0, 1],
    [40, 28, 0, 1],
    [49, 15, -1, 0],
    [35, 38, -1, 0],
    [13, 45, 0, -1],
    [42, 39, -1, 0],
  ],
);
export const worlds = [world("West Gate", venues, BUILDINGS, ZOMBIE_GATES, CITY_MAP), market, fort];
