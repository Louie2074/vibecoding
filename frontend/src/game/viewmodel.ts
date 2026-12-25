import {
  Color,
  Entity,
  StandardMaterial,
  type AppBase,
  type ContainerResource,
} from "playcanvas";
import { loadContainer } from "./assets";

const WEAPON_IDS = ["pistol", "shotgun", "rifle", "smg"] as const;
type GunId = (typeof WEAPON_IDS)[number];
type WeaponId = GunId | "lightsaber";

type Pose = {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
};

// Muzzle axes differ by model. These poses point each barrel toward the crosshair.
const WEAPON_POSE: Record<WeaponId, Pose> = {
  pistol: { position: [0.18, -0.16, -0.4], rotation: [4, 88, 0], scale: 0.13 },
  shotgun: { position: [0.17, -0.17, -0.46], rotation: [3, 90, 0], scale: 0.1 },
  rifle: { position: [0.16, -0.16, -0.46], rotation: [2, 0, 0], scale: 0.13 },
  smg: { position: [0.17, -0.16, -0.42], rotation: [3, 90, 0], scale: 0.15 },
  lightsaber: { position: [0.2, -0.22, -0.38], rotation: [-55, 8, -8], scale: 0.62 },
};

const GRIP: Record<WeaponId, [number, number, number]> = {
  pistol: [0.175, -0.195, -0.33],
  shotgun: [0.165, -0.2, -0.38],
  rifle: [0.155, -0.19, -0.4],
  smg: [0.165, -0.19, -0.36],
  lightsaber: [0.195, -0.235, -0.32],
};

export async function loadViewmodels(app: AppBase) {
  const weapons = await Promise.all(WEAPON_IDS.map((id) => loadContainer(app, `/models/weapons/${id}.glb`)));
  return {
    weapons: Object.fromEntries(WEAPON_IDS.map((id, index) => [id, weapons[index]])) as Record<GunId, ContainerResource>,
  };
}

function material(color: Color, gloss = 0.28) {
  const mat = new StandardMaterial();
  mat.diffuse = color;
  mat.gloss = gloss;
  mat.metalness = 0;
  mat.useMetalness = false;
  mat.depthTest = false;
  mat.update();
  return mat;
}

function drawOnTop(root: Entity) {
  for (const render of root.findComponents("render")) {
    for (const mesh of render.meshInstances) {
      const source = mesh.material;
      if (!(source instanceof StandardMaterial)) continue;
      const mat = source.clone();
      mat.depthTest = false;
      mat.update();
      mesh.material = mat;
    }
  }
}

function part(
  name: string,
  type: "box" | "sphere" | "capsule",
  position: [number, number, number],
  scale: [number, number, number],
  rotation: [number, number, number],
  mat: StandardMaterial,
) {
  const entity = new Entity(name);
  entity.addComponent("render", { type, material: mat, castShadows: false });
  entity.setLocalPosition(...position);
  entity.setLocalScale(...scale);
  entity.setLocalEulerAngles(...rotation);
  return entity;
}

function createHands(kind: "pistol" | "long" | "saber") {
  const root = new Entity("hands");
  const skin = material(new Color(0.86, 0.68, 0.56));
  const sleeve = material(new Color(0.18, 0.2, 0.24), 0.16);

  // Arms stay in camera space so they come up from the bottom of the screen.
  root.addChild(part("right-arm", "capsule", [0.055, -0.11, 0.09], [0.062, 0.16, 0.062], [52, 4, -14], sleeve));
  root.addChild(part("right-hand", "box", [0.012, -0.012, 0.008], [0.048, 0.055, 0.042], [18, 6, -6], skin));
  root.addChild(part("right-fingers", "box", [-0.004, -0.008, -0.028], [0.042, 0.03, 0.028], [28, 0, 0], skin));
  root.addChild(part("right-thumb", "capsule", [0.028, 0.006, -0.004], [0.014, 0.032, 0.014], [8, 10, 68], skin));

  if (kind === "long") {
    root.addChild(part("left-arm", "capsule", [-0.07, -0.1, 0.0], [0.058, 0.15, 0.058], [56, -12, 16], sleeve));
    root.addChild(part("left-hand", "box", [-0.02, -0.004, -0.055], [0.044, 0.04, 0.05], [6, -10, 8], skin));
  } else if (kind === "pistol") {
    root.addChild(part("left-hand", "box", [-0.02, -0.018, 0.006], [0.04, 0.038, 0.04], [8, -14, 10], skin));
  }

  return root;
}

export function createLightsaber() {
  const root = new Entity("lightsaber");
  const hiltMat = new StandardMaterial();
  hiltMat.diffuse = new Color(0.18, 0.2, 0.22);
  hiltMat.metalness = 0.7;
  hiltMat.gloss = 0.55;
  hiltMat.update();
  const bladeMat = new StandardMaterial();
  bladeMat.diffuse = new Color(0.35, 0.9, 1);
  bladeMat.emissive = new Color(0.25, 0.85, 1);
  bladeMat.emissiveIntensity = 3.2;
  bladeMat.update();

  const hilt = new Entity("hilt");
  hilt.addComponent("render", { type: "cylinder", material: hiltMat, castShadows: false });
  hilt.setLocalScale(0.035, 0.16, 0.035);
  root.addChild(hilt);

  const blade = new Entity("blade");
  blade.addComponent("render", { type: "cylinder", material: bladeMat, castShadows: false });
  blade.setLocalPosition(0, 0.52, 0);
  blade.setLocalScale(0.028, 0.9, 0.028);
  root.addChild(blade);
  return root;
}

export class Viewmodel {
  readonly root = new Entity("viewmodel");
  private readonly guns = new Map<WeaponId, Entity>();
  private readonly hands = new Map<WeaponId, Entity>();

  constructor(
    camera: Entity,
    assets: Awaited<ReturnType<typeof loadViewmodels>>,
  ) {
    for (const id of WEAPON_IDS) {
      const holder = new Entity(id);
      const pose = WEAPON_POSE[id];
      holder.setLocalPosition(...pose.position);
      holder.setLocalEulerAngles(...pose.rotation);
      const gun = assets.weapons[id].instantiateRenderEntity();
      gun.name = `${id}-mesh`;
      gun.setLocalScale(pose.scale, pose.scale, pose.scale);
      holder.addChild(gun);
      drawOnTop(gun);
      this.root.addChild(holder);
      this.guns.set(id, holder);

      const hands = createHands(id === "pistol" ? "pistol" : "long");
      hands.setLocalPosition(...GRIP[id]);
      this.root.addChild(hands);
      this.hands.set(id, hands);
    }

    const saber = new Entity("lightsaber-holder");
    const saberPose = WEAPON_POSE.lightsaber;
    saber.setLocalPosition(...saberPose.position);
    saber.setLocalEulerAngles(...saberPose.rotation);
    const blade = createLightsaber();
    blade.setLocalScale(saberPose.scale, saberPose.scale, saberPose.scale);
    saber.addChild(blade);
    drawOnTop(blade);
    this.root.addChild(saber);
    this.guns.set("lightsaber", saber);

    const saberHands = createHands("saber");
    saberHands.setLocalPosition(...GRIP.lightsaber);
    this.root.addChild(saberHands);
    this.hands.set("lightsaber", saberHands);

    const lamp = new Entity("viewmodel-light");
    lamp.addComponent("light", { type: "omni", intensity: 1.5, range: 2.2 });
    lamp.setLocalPosition(0.1, 0.02, -0.06);
    this.root.addChild(lamp);

    camera.addChild(this.root);
    this.show("pistol");
    this.root.enabled = false;
  }

  setVisible(visible: boolean) {
    this.root.enabled = visible;
  }

  show(weaponType: string) {
    const next = this.guns.has(weaponType as WeaponId) ? weaponType as WeaponId : "pistol";
    for (const [id, gun] of this.guns) gun.enabled = id === next;
    for (const [id, hands] of this.hands) hands.enabled = id === next;
  }

  kick(amount: number) {
    const recoil = Math.max(0, amount);
    this.root.setLocalPosition(0, -recoil * 0.03, recoil * 0.05);
    this.root.setLocalEulerAngles(-recoil * 8, 0, 0);
  }
}
