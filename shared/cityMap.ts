const MAP = [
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

type Point = { x: number; y: number };

export function tileAt(x: number, y: number) {
  return MAP[Math.floor(y)]?.[Math.floor(x)] ?? "1";
}

export function raycast(x: number, y: number, angle: number, limit = 14) {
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
    const along = hitVertical ? y + dy * distance : x + dx * distance;
    if (distance > limit) return { distance: limit, tile: "0", along: 0, hitVertical };
    if (hitVertical) {
      cellX += stepX;
      nextX += intervalX;
    } else {
      cellY += stepY;
      nextY += intervalY;
    }
    const tile = tileAt(cellX, cellY);
    if (tile !== "0") return { distance, tile, along, hitVertical };
  }
}

export function hasLineOfSight(from: Point, to: Point) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return raycast(from.x, from.y, Math.atan2(dy, dx), Math.hypot(dx, dy)).tile === "0";
}

// Keep the whole actor off walls, including when sliding past a corner.
export function moveInCity(actor: Point, dx: number, dy: number, radius = 0.18) {
  const fits = (x: number, y: number) =>
    tileAt(x - radius, y - radius) === "0" &&
    tileAt(x - radius, y + radius) === "0" &&
    tileAt(x + radius, y - radius) === "0" &&
    tileAt(x + radius, y + radius) === "0";
  if (fits(actor.x + dx, actor.y)) actor.x += dx;
  if (fits(actor.x, actor.y + dy)) actor.y += dy;
}
