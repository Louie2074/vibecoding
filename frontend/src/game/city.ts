import {
  Color,
  Entity,
  StandardMaterial,
  type AppBase,
  type ContainerResource,
} from "playcanvas";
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

export async function buildCity(app: AppBase) {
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
    Object.entries(BUILDING_SURFACE).map(([tile, name]) => [tile, surfaceMaterial(surfaces[name as keyof typeof surfaces], 2)]),
  ) as Record<string, StandardMaterial>;

  for (const [left, top, right, bottom, tile] of BUILDINGS) {
    const width = right - left;
    const depth = bottom - top;
    const height = BUILDING_HEIGHT[tile];
    box(
      app,
      `building-${tile}`,
      [left + width / 2, height / 2, top + depth / 2],
      [width, height, depth],
      buildingMats[tile],
    );
  }

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (CITY_MAP[y][x] !== "1") continue;
      box(app, "rim", [x + 0.5, BUILDING_HEIGHT["1"] / 2, y + 0.5], [1, BUILDING_HEIGHT["1"], 1], buildingMats["1"]);
    }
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
  addModel(app, van, "van", [ALLIES.aiden.x + 1.2, 0, ALLIES.aiden.y], [1.1, 1.1, 1.1], 90);
}
