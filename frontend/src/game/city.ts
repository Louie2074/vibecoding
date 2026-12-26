import { roomAt, venues } from "../../../shared/interiors";
import { Texture } from "playcanvas";
import { Color, Entity, StandardMaterial, type AppBase, type ContainerResource } from "playcanvas";
import { BUILDINGS, CITY_MAP, PARK, STREETS, ZOMBIE_GATES, streetKind } from "../../../shared/cityMap";
import { ALLIES } from "../Campaign";
import { loadContainer } from "./assets";
import { loadSurface, surfaceMaterial } from "./textures";

const WIDTH = CITY_MAP[0].length;
const HEIGHT = CITY_MAP.length;

const BUILDING_HEIGHT: Record<string, number> = {
  "1": 3.4,
  "2": 7.4,
  "3": 9.6,
  "4": 12.4,
};

const BUILDING_SURFACE: Record<string, string> = {
  "1": "concrete",
  "2": "brick",
  "3": "concrete",
  "4": "facade",
};

function box(
  app: AppBase,
  name: string,
  position: [number, number, number],
  scale: [number, number, number],
  material: StandardMaterial,
) {
  const entity = new Entity(name);
  entity.addComponent("render", { type: "box", material, castShadows: true, receiveShadows: true });
  entity.setLocalPosition(...position);
  entity.setLocalScale(...scale);
  app.root.addChild(entity);
  return entity;
}

function addModel(
  app: AppBase,
  resource: ContainerResource,
  name: string,
  position: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  yaw = 0,
) {
  const entity = resource.instantiateRenderEntity({ castShadows: true, receiveShadows: true });
  entity.name = name;
  entity.setLocalPosition(...position);
  entity.setLocalScale(...scale);
  entity.setLocalEulerAngles(0, yaw, 0);
  app.root.addChild(entity);
  return entity;
}

function lit(app: AppBase, name: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0b1927";
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 5);
  ctx.fillRect(0, 91, 512, 5);
  ctx.textAlign = "center";
  ctx.font = "900 59px system-ui";
  ctx.fillText(name, 256, 69, 480);
  const texture = new Texture(app.graphicsDevice, { width: 512, height: 96 });
  texture.setSource(canvas);
  const mat = new StandardMaterial();
  mat.useLighting = false;
  mat.emissive = Color.WHITE;
  mat.emissiveMap = texture;
  mat.update();
  return mat;
}
function furnish(app: AppBase, room: (typeof venues)[number], wall: StandardMaterial, stock: Map<string, Entity>) {
  const { x, y, right, bottom, name, color } = room;
  const shop = name === "SAFEHOUSE";
  const sign = lit(app, shop ? "$ BLOOD SHOP" : name, color);
  if (shop) {
    const screen = lit(app, "$ BLOOD SHOP", color);
    box(app, "shop terminal", [right - 1.04, 1.78, y + 2.5], [1.85, 0.43, 0.05], screen).setLocalEulerAngles(
      0,
      -90,
      0,
    );
    box(app, "shop terminal", [x + 2.5, 1.78, bottom - 1.04], [1.85, 0.43, 0.05], screen).setLocalEulerAngles(
      0,
      180,
      0,
    );
  }
  const trim = new StandardMaterial();
  trim.diffuse = new Color().fromString(color);
  trim.emissive = trim.diffuse;
  trim.emissiveIntensity = 0.65;
  trim.update();
  const steel = new StandardMaterial();
  steel.diffuse = new Color(0.16, 0.22, 0.28);
  steel.update();
  for (const [a, b, w, h] of room.walls) box(app, "wall", [a + w / 2, 1.55, b + h / 2], [w, 3.1, h], wall);
  box(app, "north sign", [x + 2.5, 2.88, y - 0.03], [3, 0.55, 0.04], sign).setLocalEulerAngles(0, 180, 0);
  box(app, "west sign", [x - 0.03, 2.88, y + 2.5], [3, 0.55, 0.04], sign).setLocalEulerAngles(0, -90, 0);
  box(app, "ceiling strip", [x + 2.5, 3.05, y + 2], [2.4, 0.04, 0.13], trim);
  box(app, "entry", [x + 2.5, 0.055, y + 0.5], [1, 0.02, 1], trim);
  box(app, "entry", [x + 0.5, 0.055, y + 2.5], [1, 0.02, 1], trim);
  box(app, "inventory rail", [right - 1.025, 1.35, (y + bottom) / 2], [0.045, 0.09, bottom - y - 2], trim);
  for (const b of room.boxes) {
    const crate = box(app, b.id, [b.x, 0.49, b.y], [0.56, 0.9, 0.74], steel);
    const lid = box(app, "supply beacon", [b.x, 0.97, b.y], [0.59, 0.09, 0.77], trim);
    stock.set(b.id, lid);
    const tag = box(
      app,
      "supply label",
      [b.x + (b.x < x + 2 ? 0.29 : -0.29), 0.66, b.y],
      [0.68, 0.18, 0.02],
      lit(app, b.item.toUpperCase(), color),
    );
    tag.setLocalEulerAngles(0, b.x < x + 2 ? 90 : -90, 0);
    crate.render!.castShadows = false;
  }
}

export async function buildCity(app: AppBase) {
  const stock = new Map<string, Entity>();
  const [asphalt, paving, grass, brick, concrete, facade, lamp, treeLarge, treeSmall, planter, van] =
    await Promise.all([
      loadSurface(app, "asphalt"),
      loadSurface(app, "paving"),
      loadSurface(app, "grass"),
      loadSurface(app, "brick"),
      loadSurface(app, "concrete"),
      loadSurface(app, "facade"),
      loadContainer(app, "/models/kenney/roads/light-square.glb"),
      loadContainer(app, "/models/kenney/suburban/tree-large.glb"),
      loadContainer(app, "/models/kenney/suburban/tree-small.glb"),
      loadContainer(app, "/models/kenney/suburban/planter.glb"),
      loadContainer(app, "/models/kenney/cars/van.glb"),
    ]);

  const surfaces = { asphalt, paving, grass, brick, concrete, facade };
  box(app, "ground", [WIDTH / 2, -0.05, HEIGHT / 2], [WIDTH, 0.1, HEIGHT], surfaceMaterial(asphalt, 24));

  const pavingMat = surfaceMaterial(paving, 1);
  const grassMat = surfaceMaterial(grass, 1);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (CITY_MAP[y][x] !== "0") continue;
      const kind = streetKind(x + 0.5, y + 0.5);
      if (kind === "asphalt") continue;
      box(app, kind, [x + 0.5, 0.02, y + 0.5], [1, 0.04, 1], kind === "park" ? grassMat : pavingMat);
    }
  }

  const buildingMats = Object.fromEntries(
    Object.entries(BUILDING_SURFACE).map(([tile, name]) => [
      tile,
      surfaceMaterial(surfaces[name as keyof typeof surfaces], 2),
    ]),
  ) as Record<string, StandardMaterial>;

  for (const [left, top, right, bottom, tile] of BUILDINGS) {
    const width = right - left;
    const depth = bottom - top;
    const height = BUILDING_HEIGHT[tile];
    const room = roomAt(left, top);
    if (room) {
      furnish(app, room, buildingMats[tile], stock);
      box(
        app,
        "upper floors",
        [left + width / 2, (height + 3.1) / 2, top + depth / 2],
        [width, height - 3.1, depth],
        buildingMats[tile],
      );
      continue;
    }
    box(
      app,
      `building-${tile}`,
      [left + width / 2, height / 2, top + depth / 2],
      [width, height, depth],
      buildingMats[tile],
    );
  }

  // The solid outer ring has four continuous faces. Avoid one draw per tile.
  const h = BUILDING_HEIGHT["1"];
  for (const y of [0.5, HEIGHT - 0.5]) box(app, "rim", [WIDTH / 2, h / 2, y], [WIDTH, h, 1], buildingMats["1"]);
  for (const x of [0.5, WIDTH - 0.5])
    box(app, "rim", [x, h / 2, HEIGHT / 2], [1, h, HEIGHT - 2], buildingMats["1"]);
  // Street bands mark the armory, park and evacuation intersection.
  for (const [x, y, color] of [
    [8, 8, 0xffbc52],
    [16, 16, 0x42d6d0],
    [16, 34, 0xaff097],
  ]) {
    const paint = new StandardMaterial();
    paint.diffuse = paint.emissive = new Color(
      (color >> 16) / 255,
      ((color >> 8) & 255) / 255,
      (color & 255) / 255,
    );
    paint.emissiveIntensity = 0.4;
    paint.update();
    for (const offset of [-0.8, -0.4, 0, 0.4, 0.8])
      box(app, "crosswalk", [x + offset, 0.049, y + 1.35], [0.19, 0.01, 0.78], paint);
  }
  const doorMat = new StandardMaterial();
  doorMat.diffuse = new Color(0.18, 0.14, 0.12);
  doorMat.update();
  for (const gate of ZOMBIE_GATES) {
    box(
      app,
      "gate",
      [gate.x + 0.5 + gate.dx * 0.51, 1.05, gate.y + 0.5 + gate.dy * 0.51],
      [gate.dx ? 0.08 : 0.78, 2.1, gate.dy ? 0.08 : 0.78],
      doorMat,
    );
  }

  for (const [top, bottom] of STREETS.horizontal) {
    for (const [left, right] of STREETS.vertical) {
      addModel(app, lamp, "lamp", [(left + right) / 2, 0, (top + bottom) / 2], [4, 7, 4]);
    }
  }
  for (const [x, z, large] of [
    [PARK.left + 1.2, PARK.top + 1.2, true],
    [PARK.right - 1.4, PARK.top + 1.4, false],
    [PARK.left + 2.4, PARK.bottom - 1.7, true],
    [PARK.left + 0.8, PARK.bottom - 1.4, false],
    [PARK.right - 0.9, PARK.bottom - 1.9, true],
  ] as const) {
    addModel(app, large ? treeLarge : treeSmall, "tree", [x, 0, z], [6, 6, 6]);
  }
  addModel(app, planter, "planter", [(PARK.left + PARK.right) / 2, 0, (PARK.top + PARK.bottom) / 2], [3, 3, 3]);
  const extractionVan = addModel(app, van, "van", [ALLIES.aiden.x + 1.2, 0, ALLIES.aiden.y], [1.1, 1.1, 1.1], 90);
  extractionVan.enabled = false;
  return { stock, extractionVan };
}
