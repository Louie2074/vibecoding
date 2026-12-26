import { arenas, island } from "../../../shared/worlds";
import { venues } from "../../../shared/interiors";
import { Texture } from "playcanvas";
import { Color, Entity, StandardMaterial, type AppBase, type ContainerResource } from "playcanvas";
import { CITY_MAP, PARK, STREETS, streetKind } from "../../../shared/cityMap";
import { ALLIES, missions, deadDrops, jobs } from "../Campaign";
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

type Scene = Pick<AppBase, "root" | "graphicsDevice">;
function box(
  app: Scene,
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
  app: Scene,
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

function lit(app: Scene, name: string, color: string) {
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
function furnish(
  app: Scene,
  room: (typeof venues)[number],
  wall: StandardMaterial,
  stock: Map<string, Entity>,
) {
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

  const pavingMat = surfaceMaterial(paving, 1);
  const grassMat = surfaceMaterial(grass, 1);
  function buildMap(index: number) {
    const world = arenas[index];
    const root = new Entity(world.name);
    const scene = { root, graphicsDevice: app.graphicsDevice };
    const stock = new Map<string, Entity>();
    function paint(color: string) {
      const m = new StandardMaterial();
      m.diffuse = new Color().fromString(color);
      m.emissive = m.diffuse;
      m.emissiveIntensity = 0.35;
      m.update();
      return m;
    }
    const trim = paint(["#ff8244", "#ff8244", "#ffb530", "#ff395b", "#45d5ff", "#57efcd"][index]),
      gold = paint("#ffcf58");
    box(
      scene,
      "ground",
      [WIDTH / 2, -0.05, HEIGHT / 2],
      [WIDTH, 0.1, HEIGHT],
      world === island
        ? paint("#e2b875")
        : surfaceMaterial(index === 1 ? paving : index >= 2 ? concrete : asphalt, 24),
    );
    if (!index)
      for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
          if (CITY_MAP[y][x] !== "0") continue;
          const kind = streetKind(x + 0.5, y + 0.5);
          if (kind === "asphalt") continue;
          box(scene, kind, [x + 0.5, 0.02, y + 0.5], [1, 0.04, 1], kind === "park" ? grassMat : pavingMat);
        }
      }

    const buildingMats = Object.fromEntries(
      Object.entries(BUILDING_SURFACE).map(([tile, name]) => [
        tile,
        surfaceMaterial(surfaces[name as keyof typeof surfaces], 2),
      ]),
    ) as Record<string, StandardMaterial>;

    const navy = paint("#12354d"),
      rust = paint("#a94325"),
      cold = paint("#b4c8dc"),
      slate = paint("#273046");
    if (world === island) {
      const sea = paint("#087e92"),
        foam = paint("#87e6dc"),
        wood = paint("#754335");
      const leaves = [paint("#176b48"), paint("#529946")];
      box(scene, "sea", [32, -0.42, 26], [420, 0.2, 420], sea);
      for (let i = 0; i < 56; i++) {
        const angle = i * 2.4,
          r = 43 + (i % 13) * 2;
        box(
          scene,
          "whitecap",
          [32 + Math.cos(angle) * r, -0.31, 26 + Math.sin(angle) * r],
          [2 + (i % 5), 0.03, 0.24],
          foam,
        );
      }
      for (const [x, z] of [
        [2, 0.5],
        [14, 0.5],
        [42, 0.5],
        [61, 0.5],
        [0.5, 17],
        [0.5, 36],
        [63.5, 15],
        [63.5, 42],
        [8, 51.5],
        [27, 51.5],
        [50, 51.5],
        [19, 6],
        [52, 11],
        [58, 26],
        [6, 20],
        [34, 45],
      ]) {
        const h = 5 + ((x + z) % 3);
        box(scene, "palm", [x, h / 2, z], [0.42, h, 0.42], wood);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          box(
            scene,
            "frond",
            [x + 1.24 * Math.cos(a), h - 0.32, z + 1.24 * Math.sin(a)],
            [2.8, 0.16, 0.82],
            leaves[i % 2],
          ).setLocalEulerAngles(0, -60 * i, -12 - (i % 2) * 9);
        }
      }
      box(scene, "PA mast", [31, 5, 23], [0.35, 10, 0.35], wood);
      for (const y of [7, 8.4]) {
        box(scene, "horn", [31, y, 23.6], [1.7, 1, 1.3], gold);
        box(scene, "speaker", [31, y, 24.26], [1.52, 0.82, 0.05], slate);
        for (const dy of [-0.24, 0, 0.24]) box(scene, "grille", [31, y + dy, 24.3], [1.5, 0.04, 0.05], trim);
      }
      box(scene, "beacon", [31, 10, 23], [0.5, 0.5, 0.5], paint("#ff2814"));
      // Paul's launch is offshore, beyond the playable beach.
      box(scene, "hull", [24, 0, -9], [5, 1, 9], navy);
      box(scene, "deck", [24, 0.55, -9], [5, 0.14, 9], foam);
      box(scene, "cabin", [24, 1.6, -11], [4, 2, 3], foam);
      box(scene, "windshield", [24, 2, -9.48], [3.8, 0.95, 0.08], navy);
      const paul = { ...scene, root: new Entity("Paul") };
      root.addChild(paul.root);
      paul.root.setLocalPosition(24, 0.62, -8);
      const suit = paint("#a52b49"),
        mask = paint("#191d31");
      box(paul, "jacket", [0, 1.13, 0], [0.55, 0.68, 0.32], suit);
      box(paul, "hood", [0, 1.69, 0], [0.44, 0.48, 0.42], mask);
      box(paul, "visor", [0, 1.73, 0.21], [0.46, 0.13, 0.04], gold);
      box(paul, "headband", [0, 1.88, 0], [0.47, 0.08, 0.44], suit);
      for (const d of [-1, 1]) {
        box(paul, "boot", [d * 0.15, 0.43, 0], [0.23, 0.85, 0.28], mask);
        box(paul, "sleeve", [d * 0.36, 1.23, 0], [0.18, 0.46, 0.28], suit);
        box(paul, "glove", [d * 0.36, 1.08, 0.2], [0.16, 0.18, 0.42], mask);
      }
      box(paul, "radio", [0.35, 1.26, 0.39], [0.17, 0.37, 0.1], mask);
      box(paul, "antenna", [0.39, 1.55, 0.39], [0.025, 0.25, 0.03], mask);
    }
    if (index === 2) {
      for (const x of [13, 38, 56]) {
        box(scene, "gantry mast", [x, 5, 5], [1, 10, 1], gold);
        box(scene, "crane beam", [x, 10, 11], [0.75, 0.64, 16], gold);
        box(scene, "cable", [x, 8, 18], [0.12, 4, 0.12], slate);
        box(scene, "hoist block", [x, 6, 18], [0.72, 0.6, 0.5], gold);
        box(scene, "shank", [x, 5.37, 18], [0.15, 0.72, 0.16], slate);
        box(scene, "hook", [x, 5.03, 18.29], [0.15, 0.18, 0.74], gold);
        box(scene, "hook tip", [x, 5.19, 18.59], [0.15, 0.34, 0.16], gold);
      }
      for (let x = 4; x < 61; x += 4) box(scene, "pier markings", [x, 0.02, 33], [2, 0.04, 0.15], gold);
    }
    if (index === 3) {
      // A bank of drives on the lab wall beside the server interaction.
      box(scene, "evidence archive", [26.97, 1.45, 8], [0.1, 2.9, 3.4], slate);
      for (const z of [7, 8, 9]) {
        for (let i = 0; i < 6; i++) {
          box(scene, "drive", [26.89, 0.5 + i * 0.3, z], [0.08, 0.22, 0.9], navy);
          box(scene, "status", [26.84, 0.5 + i * 0.3, z + 0.3], [0.03, 0.06, 0.15], i === 4 ? trim : cold);
        }
      }
      box(scene, "archive ID", [26.88, 2.54, 8], [2.3, 0.45, 0.04], lit(scene, "HELIX / 04", "#ff5669"))
        .setLocalEulerAngles(0, -90, 0);
      box(scene, "vault ceiling", [32, 9.5, 26], [64, 0.2, 52], slate);
      for (let z = 3; z < 51; z += 5) box(scene, "overhead strip", [32, 8.9, z], [61, 0.18, 0.32], cold);
    }
    for (const [left, top, right, bottom, tile] of world.blocks) {
      const width = right - left;
      const depth = bottom - top;
      const height = BUILDING_HEIGHT[tile];
      const room = world.rooms.find((v) => v.x === left && v.y === top);
      if (tile === "7" || tile === "8") {
        const x = left + width / 2,
          z = top + depth / 2,
          lab = tile === "8";
        const h = lab ? 9 : 3.1;
        box(
          scene,
          lab ? "isolation block" : "freight",
          [x, h / 2, z],
          [width, h, depth],
          lab ? cold : left % 2 ? navy : rust,
        );
        for (const y of lab ? [0.28, 1.5, 4] : [0.16, 2.94])
          box(
            scene,
            "stripe",
            [x, y, z],
            [width + 0.04, 0.13, depth + 0.04],
            lab && y !== 1.5 ? slate : trim,
          );
        if (!lab) {
          const wide = width > depth;
          for (let j = 1; j < Math.max(width, depth); j += 2)
            box(
              scene,
              "rib",
              [wide ? left + j : x, 1.55, wide ? z : top + j],
              wide ? [0.12, 3, depth + 0.1] : [width + 0.1, 3, 0.12],
              slate,
            );
        }
        continue;
      }
      if (tile === "5" || tile === "6") {
        const x = left + width / 2,
          z = top + depth / 2;
        if (tile === "5") {
          box(scene, "timber kiosk", [x, 0.66, z], [width, 1.32, depth], buildingMats["2"]);
          for (const dx of [-1, 1])
            for (const dz of [-1, 1])
              box(
                scene,
                "awning post",
                [x + dx * (width / 2 - 0.15), 2, z + dz * (depth / 2 - 0.15)],
                [0.14, 2, 0.14],
                buildingMats["1"],
              );
          for (let j = 0; j < width; j++)
            box(
              scene,
              "striped canvas",
              [left + j + 0.5, 3, z],
              [1, 0.34, depth + 0.55],
              j % 2 ? gold : trim,
            );
          box(scene, "shutter", [x, 2, z], [width - 0.1, 1.7, depth - 0.1], buildingMats["3"]);
        } else {
          box(scene, "bastion", [x, 2.6, z], [width, 5.2, depth], buildingMats["3"]);
          box(scene, "light band", [x, 4.6, z], [width + 0.06, 0.19, depth + 0.06], trim);
          for (const dx of [-1, 1])
            for (const dz of [-1, 1])
              box(
                scene,
                "turret",
                [x + dx * (width / 2 - 0.75), 3.4, z + dz * (depth / 2 - 0.75)],
                [1.5, 6.8, 1.5],
                buildingMats["4"],
              );
        }
        continue;
      }
      if (room) {
        furnish(scene, room, buildingMats[tile], stock);
        box(
          scene,
          "upper floors",
          [left + width / 2, (height + 3.1) / 2, top + depth / 2],
          [width, height - 3.1, depth],
          buildingMats[tile],
        );
        continue;
      }
      box(
        scene,
        `building-${tile}`,
        [left + width / 2, height / 2, top + depth / 2],
        [width, height, depth],
        buildingMats[tile],
      );
    }

    // The solid outer ring has four continuous faces. Avoid one draw per tile.
    const h = world === island ? 0.56 : BUILDING_HEIGHT["1"];
    for (const y of [0.5, HEIGHT - 0.5])
      box(scene, "rim", [WIDTH / 2, h / 2, y], [WIDTH, h, 1], buildingMats["1"]);
    for (const x of [0.5, WIDTH - 0.5])
      box(scene, "rim", [x, h / 2, HEIGHT / 2], [1, h, HEIGHT - 2], buildingMats["1"]);
    // Street bands mark the armory, park and evacuation intersection.
    if (!index)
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
          box(scene, "crosswalk", [x + offset, 0.049, y + 1.35], [0.19, 0.01, 0.78], paint);
      }
    const doorMat = new StandardMaterial();
    doorMat.diffuse = new Color(0.18, 0.14, 0.12);
    doorMat.update();
    for (const gate of world.gates) {
      box(
        scene,
        "gate",
        [gate.x + 0.5 + gate.dx * 0.51, 1.05, gate.y + 0.5 + gate.dy * 0.51],
        [gate.dx ? 0.08 : 0.78, 2.1, gate.dy ? 0.08 : 0.78],
        doorMat,
      );
    }

    if (!index) {
      for (const [top, bottom] of STREETS.horizontal) {
        for (const [left, right] of STREETS.vertical) {
          addModel(scene, lamp, "lamp", [(left + right) / 2, 0, (top + bottom) / 2], [4, 7, 4]);
        }
      }
      for (const [x, z, large] of [
        [PARK.left + 1.2, PARK.top + 1.2, true],
        [PARK.right - 1.4, PARK.top + 1.4, false],
        [PARK.left + 2.4, PARK.bottom - 1.7, true],
        [PARK.left + 0.8, PARK.bottom - 1.4, false],
        [PARK.right - 0.9, PARK.bottom - 1.9, true],
      ] as const) {
        addModel(scene, large ? treeLarge : treeSmall, "tree", [x, 0, z], [6, 6, 6]);
      }
      addModel(
        scene,
        planter,
        "planter",
        [(PARK.left + PARK.right) / 2, 0, (PARK.top + PARK.bottom) / 2],
        [3, 3, 3],
      );
    }
    if (index === 4) {
      // Mount the three transmitters on the bastions beside the ground controls.
      for (const [x, z] of [
        [30, 5],
        [12, 20],
        [35.8, 34],
      ]) {
        box(scene, "mast", [x, 9.4, z], [0.26, 8.4, 0.26], slate);
        for (const h of [8, 10.5, 12.5]) {
          box(scene, "antenna", [x, h, z], [2.2, 0.15, 0.3], trim);
          for (const dx of [-1, 1]) box(scene, "panel", [x + dx, h, z], [0.32, 1.35, 0.42], cold);
        }
        box(scene, "warning light", [x, 13.7, z], [0.36, 0.38, 0.36], gold);
      }
    }
    const job = jobs[index] ?? jobs[0];
    const terminal = new Entity("side-job");
    root.addChild(terminal);
    terminal.setLocalPosition(job.x, 0, job.y);
    const panel = { ...scene, root: terminal };
    const signal = paint("#43ddff");
    box(panel, "radio", [0, 0.46, 0], [0.5, 0.92, 0.32], buildingMats["1"]);
    box(panel, "display", [0, 1, 0], [0.5, 0.22, 0.33], signal);
    const sign = lit(panel, "DEFEND", "#43ddff");
    for (const angle of [0, 90])
      box(panel, "side sign", [0, 1.55, 0], [1.12, 0.26, 0.05], sign).setLocalEulerAngles(0, angle, 0);
    const drop = deadDrops[index] ?? deadDrops[0];
    const stash = new Entity("hidden-case");
    root.addChild(stash);
    stash.setLocalPosition(drop.x, 0, drop.y);
    const caseScene = { ...scene, root: stash };
    box(caseScene, "case", [0, 0.18, 0], [0.72, 0.36, 0.43], trim);
    for (const offset of [-0.23, 0.23]) box(caseScene, "buckle", [offset, 0.2, 0], [0.065, 0.39, 0.45], gold);
    box(caseScene, "signal", [0, 0.55, 0], [0.07, 0.35, 0.07], gold);
    const target = missions[index] ?? missions[0];
    const marker = new Entity("mission");
    root.addChild(marker);
    if (target) {
      const ctx = { ...scene, root: marker };
      const { x, y, label } = target;
      box(ctx, "terminal", [x, 0.64, y], [0.6, 1.28, 0.6], buildingMats["1"]);
      box(ctx, "target", [x, 1.4, y], [0.68, 0.28, 0.68], gold);
      const screen = lit(ctx, index >= 2 ? "OBJECTIVE" : label.toUpperCase(), "#ffcf58");
      for (const angle of [0, 90])
        box(ctx, "objective sign", [x, 2.12, y], [1.8, 0.4, 0.05], screen).setLocalEulerAngles(0, angle, 0);
      if (index === 1)
        for (let j = 0; j < 24; j++) {
          const a = (j * Math.PI) / 12;
          box(
            ctx,
            "hold perimeter",
            [x + Math.sin(a) * 2.5, 0.035, y + Math.cos(a) * 2.5],
            [0.5, 0.04, 0.1],
            gold,
          ).setLocalEulerAngles(0, (a * 180) / Math.PI, 0);
        }
    }
    root.enabled = index === 0;
    app.root.addChild(root);
    return { root, stock, marker, stash, terminal };
  }
  const scenes = new Map<number, ReturnType<typeof buildMap>>();
  let active = -1;
  function showMap(index: number) {
    if (active !== index) {
      const previous = scenes.get(active);
      if (previous) previous.root.enabled = false;
      if (!scenes.has(index)) scenes.set(index, buildMap(index));
      active = index;
      scenes.get(index)!.root.enabled = true;
    }
    return scenes.get(index)!;
  }
  showMap(0);
  const extractionVan = addModel(
    app,
    van,
    "van",
    [ALLIES.aiden.x + 3.3, 0, ALLIES.aiden.y],
    [1.1, 1.1, 1.1],
    90,
  );
  extractionVan.enabled = false;
  return { showMap, extractionVan };
}
