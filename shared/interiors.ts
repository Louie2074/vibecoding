// Ground floors share their exact wall rectangles with the renderer.
export const rewards = {
  smg: "SMG",
  rifle: "Rifle",
  armor: "Armor +30",
  med: "Trauma kit +50 HP",
  ammo: "Ammo · 2 magazines",
  stim: "Adrenaline · sprint 25s",
  shock: "Shock rounds · 12 shots",
  pass: "Metro express",
  cache: "Sealed cache · armor + ammo / alerts 2",
};
type Loot = keyof typeof rewards;
function venue(name: string, x: number, y: number, color: string, first: Loot, second: Loot) {
  const h = y <= 10 ? 4 : 5;
  const right = x + 5,
    bottom = y + h;
  // Open north and west exits. The outer lintels are above jump height.
  const walls = [
    [x, y, 2, 1],
    [x + 3, y, 2, 1],
    [x, y + 1, 1, 1],
    [x, y + 3, 1, h - 3],
    [x + 4, y + 1, 1, h - 1],
    [x + 1, bottom - 1, 3, 1],
  ];
  const boxes = [first, second].map((item, i) => ({
    id: name + i,
    item,
    x: x + (i ? 3.66 : 1.34),
    y: i ? bottom - 1.55 : y + 1.48,
  }));
  return { name, x, y, right, bottom, color, walls, boxes };
}
export const venues = [
  venue("POLICE", 10, 10, "#63bcff", "smg", "armor"),
  venue("HOSPITAL", 19, 2, "#73ffb5", "med", "stim"),
  venue("METRO N", 28, 2, "#ffe677", "ammo", "pass"),
  venue("SAFEHOUSE", 10, 27, "#73ffb5", "med", "armor"),
  venue("MARKET", 19, 27, "#ffaa52", "stim", "ammo"),
  venue("CHECKPOINT", 37, 18, "#63bcff", "rifle", "cache"),
  venue("FUEL STOP", 46, 27, "#ffaa52", "ammo", "shock"),
  venue("RADIO", 28, 36, "#ffa5dd", "shock", "stim"),
  venue("METRO S", 46, 36, "#ffe677", "med", "pass"),
  venue("BUNKER", 10, 36, "#ffa5dd", "cache", "shock"),
];
export const boxes = venues.flatMap((v) => v.boxes);
export type Supply = (typeof boxes)[number];
export function roomAt(x: number, y: number) {
  return venues.find((v) => x >= v.x && x < v.right && y >= v.y && y < v.bottom);
}
