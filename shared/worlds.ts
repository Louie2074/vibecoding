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
const docks = layout(
  "Blackwater Docks",
  ["FUEL STOP", "CHECKPOINT", "BUNKER"],
  [
    [2, 3, 16, 9, "2"],
    [19, 3, 23, 12, "7"],
    [29, 2, 47, 9, "3"],
    [52, 3, 61, 23, "7"],
    [2, 13, 6, 22, "7"],
    [11, 13, 16, 16, "7"],
    [11, 21, 22, 24, "7"],
    [18, 28, 29, 31, "7"],
    [27, 12, 30, 23, "7"],
    [34, 12, 46, 15, "7"],
    [32, 25, 43, 28, "7"],
    [2, 35, 6, 45, "7"],
    [19, 35, 22, 44, "7"],
    [27, 36, 42, 42, "2"],
    [46, 35, 61, 44, "7"],
    [2, 47, 61, 50, "7"],
  ],
  [
    [9, 8, 0, 1],
    [5, 18, 1, 0],
    [11, 14, -1, 0],
    [15, 21, 0, -1],
    [27, 17, -1, 0],
    [21, 28, 0, -1],
    [33, 27, 0, 1],
    [41, 14, 0, 1],
    [5, 38, 1, 0],
    [27, 39, -1, 0],
    [53, 35, 0, -1],
    [52, 13, -1, 0],
  ],
);
const helix = layout(
  "Project Helix",
  ["POLICE", "HOSPITAL", "RADIO", "BUNKER"],
  [
    [3, 2, 6, 22, "8"],
    [10, 3, 16, 6, "8"],
    [19, 10, 23, 22, "8"],
    [27, 2, 30, 12, "8"],
    [34, 3, 51, 6, "8"],
    [34, 10, 38, 27, "8"],
    [42, 10, 49, 15, "8"],
    [53, 2, 59, 23, "8"],
    [10, 19, 15, 23, "8"],
    [3, 26, 6, 45, "8"],
    [19, 27, 30, 32, "8"],
    [27, 19, 30, 24, "8"],
    [42, 19, 49, 27, "8"],
    [34, 31, 49, 34, "8"],
    [53, 28, 59, 45, "8"],
    [19, 36, 24, 46, "8"],
    [38, 38, 49, 45, "8"],
    [8, 46, 17, 49, "8"],
    [28, 46, 34, 49, "8"],
  ],
  [
    [5, 14, 1, 0],
    [14, 22, 0, 1],
    [19, 15, -1, 0],
    [27, 8, -1, 0],
    [34, 14, -1, 0],
    [37, 23, 1, 0],
    [42, 21, -1, 0],
    [34, 32, -1, 0],
    [5, 35, 1, 0],
    [23, 41, 1, 0],
    [53, 29, -1, 0],
    [38, 41, -1, 0],
  ],
);
export const worlds = [
  world("West Gate", venues, BUILDINGS, ZOMBIE_GATES, CITY_MAP),
  market,
  docks,
  helix,
  fort,
];

// Keep bonus arenas outside the seeded Daily rotation.
export const island = layout(
  "Epstein’s Island",
  [],
  [
    [4, 11, 12, 14, "7"],
    [17, 5, 22, 12, "5"],
    [29, 9, 38, 12, "7"],
    [46, 5, 53, 14, "5"],
    [5, 19, 9, 24, "5"],
    [17, 18, 21, 25, "7"],
    [29, 21, 34, 26, "5"],
    [42, 19, 50, 22, "7"],
    [55, 23, 60, 29, "5"],
    [22, 31, 29, 34, "7"],
    [39, 29, 43, 37, "7"],
    [49, 35, 56, 40, "5"],
    [6, 39, 13, 43, "5"],
    [18, 42, 26, 45, "7"],
    [32, 40, 36, 47, "5"],
    [44, 44, 52, 47, "7"],
  ],
  [
    [7, 13, 0, 1],
    [21, 8, 1, 0],
    [32, 11, 0, 1],
    [46, 9, -1, 0],
    [8, 22, 1, 0],
    [17, 20, -1, 0],
    [31, 25, 0, 1],
    [45, 21, 0, 1],
    [55, 26, -1, 0],
    [24, 31, 0, -1],
    [39, 32, -1, 0],
    [49, 38, -1, 0],
    [10, 39, 0, -1],
    [23, 42, 0, -1],
    [35, 43, 1, 0],
    [48, 44, 0, -1],
  ],
);
export const arenas = [...worlds, island];
export const islandIndex = arenas.indexOf(island);
