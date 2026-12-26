import { customArm, type ArmId } from "./armory";
import { buildArm } from "./customArms";
import {
  BLEND_ADDITIVEALPHA,
  Mesh,
  MeshInstance,
  CULLFACE_NONE,
  Quat,
  Vec3,
  Color,
  Entity,
  StandardMaterial,
  type AppBase,
  type ContainerResource,
} from "playcanvas";
import { saberPose } from "./saberMotion";
import { loadContainer } from "./assets";

const WEAPON_IDS = ["pistol", "shotgun", "rifle", "smg"] as const;
type GunId = (typeof WEAPON_IDS)[number];
type WeaponId = GunId | "lightsaber" | "laser";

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
  laser: { position: [0.12, -0.22, -0.36], rotation: [22, 0, 0], scale: 0.78 },
};

// Centers of the forward barrel rings in viewmodel coordinates before recoil.
const tips: Record<GunId, Vec3> = {
  pistol: new Vec3(0.1915, -0.089, -0.589),
  shotgun: new Vec3(0.171, -0.148, -0.895),
  rifle: new Vec3(0.16, -0.133, -0.539),
  smg: new Vec3(0.169, -0.174, -0.44),
};
const GRIP: Record<WeaponId, [number, number, number]> = {
  pistol: [0.175, -0.195, -0.33],
  shotgun: [0.165, -0.2, -0.38],
  rifle: [0.155, -0.19, -0.4],
  smg: [0.165, -0.19, -0.36],
  lightsaber: [0.195, -0.235, -0.32],
  laser: [0.17, -0.22, -0.32],
};

export async function loadViewmodels(app: AppBase) {
  const weapons = await Promise.all(WEAPON_IDS.map((id) => loadContainer(app, `/models/weapons/${id}.glb`)));
  return {
    weapons: Object.fromEntries(WEAPON_IDS.map((id, index) => [id, weapons[index]])) as Record<
      GunId,
      ContainerResource
    >,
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

function createHands(kind: "pistol" | "long" | "saber" | "suit") {
  const root = new Entity("hands");
  const suit = kind === "suit";
  const skin = material(suit ? new Color(0.78, 0.16, 0.12) : new Color(0.86, 0.68, 0.56), suit ? 0.55 : 0.28);
  const sleeve = material(suit ? new Color(0.72, 0.12, 0.1) : new Color(0.18, 0.2, 0.24), suit ? 0.5 : 0.16);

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
  } else if (kind === "suit") {
    root.addChild(part("left-arm", "capsule", [-0.07, -0.1, 0.0], [0.058, 0.15, 0.058], [56, -12, 16], sleeve));
    root.addChild(part("left-hand", "box", [-0.02, -0.004, -0.055], [0.044, 0.04, 0.05], [6, -10, 8], skin));
  }

  return root;
}

export function createGauntlets() {
  const root = new Entity("laser");
  const red = material(new Color(0.78, 0.14, 0.1), 0.62);
  const gold = material(new Color(0.86, 0.68, 0.22), 0.7);
  const palm = new StandardMaterial();
  palm.diffuse = new Color(0.2, 0.85, 1);
  palm.emissive = new Color(0.15, 0.75, 1);
  palm.emissiveIntensity = 2.4;
  palm.depthTest = false;
  palm.update();

  root.addChild(part("right-gauntlet", "box", [0.055, -0.008, -0.02], [0.05, 0.038, 0.09], [28, 2, -4], red));
  root.addChild(part("right-cuff", "box", [0.052, -0.016, 0.03], [0.056, 0.042, 0.028], [28, 2, -4], gold));
  root.addChild(part("right-palm", "sphere", [0.05, 0.012, -0.055], [0.026, 0.026, 0.026], [0, 0, 0], palm));
  root.addChild(part("left-gauntlet", "box", [-0.05, -0.014, -0.035], [0.048, 0.036, 0.086], [30, -6, 6], red));
  root.addChild(part("left-cuff", "box", [-0.048, -0.022, 0.014], [0.054, 0.04, 0.026], [30, -6, 6], gold));
  root.addChild(part("left-palm", "sphere", [-0.054, 0.006, -0.07], [0.024, 0.024, 0.024], [0, 0, 0], palm));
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
  private readonly trail = new Entity("blade-ribbon");
  private readonly ribbon: Mesh;
  private readonly points = new Float32Array(9 * 6);
  private readonly armAxis = new Vec3();
  private readonly armRotation = new Quat();
  private readonly arm: Entity;
  private readonly beam: Entity;
  private readonly glow: Entity;
  private beamFx!: Entity;

  saber(age: number, draw: number, reverse: boolean, hit: boolean, reduced: boolean, aspect: number) {
    const pose = saberPose(age, reverse, reduced);
    // Keep the grip in frame as the horizontal field narrows in portrait.
    const width = Math.min(1, aspect * 1.2);
    const x = pose.x * width,
      y = pose.y,
      z = pose.z;
    const holder = this.guns.get("lightsaber")!;
    holder.setLocalPosition(x, y, z);
    holder.setLocalEulerAngles(pose.pitch, 0, pose.roll);
    const hands = this.hands.get("lightsaber")!;
    hands.setLocalPosition(x - 0.01, y + 0.012, z + 0.01);
    const axis = this.armAxis.set(0.215 * width - x, -0.34 - y, -0.19 - z);
    this.arm.setLocalPosition(axis.x / 2, axis.y / 2, axis.z / 2);
    this.arm.setLocalScale(0.062, axis.length(), 0.062);
    this.arm.setLocalRotation(this.armRotation.setFromDirections(Vec3.UP, axis.normalize()));

    const length = 0.9 * Math.max(0.001, Math.min(1, draw / 0.18));
    const pulse = hit && !reduced ? Math.max(0, 1 - Math.abs(age - 0.085) / 0.09) : 0;
    this.beam.setLocalScale(0.023, length, 0.023);
    this.beam.setLocalPosition(0, 0.07 + length / 2, 0);
    this.glow.setLocalPosition(0, 0.07 + length / 2, 0);
    const radius = 0.046 + pulse * 0.035;
    this.glow.setLocalScale(radius, length + 0.008, radius);
    this.trail.enabled = !reduced && age > 0 && age < 0.22;
    if (!this.trail.enabled) return;
    // Join samples of the actual blade path, fading out at the oldest sample.
    for (let i = 0; i <= 8; i++) {
      const p = saberPose(age - i * 0.006, reverse, false);
      this.armRotation.setFromEulerAngles(p.pitch, 0, p.roll).transformVector(Vec3.UP, axis);
      for (let j = 0; j < 2; j++) {
        const distance = (j ? 0.97 : 0.09) * WEAPON_POSE.lightsaber.scale;
        const offset = i * 6 + j * 3;
        this.points[offset] = p.x * width + axis.x * distance;
        this.points[offset + 1] = p.y + axis.y * distance;
        this.points[offset + 2] = p.z + axis.z * distance;
      }
    }
    this.ribbon.setPositions(this.points);
    this.ribbon.update();
  }
  readonly root = new Entity("viewmodel");
  private readonly guns = new Map<WeaponId, Entity>();
  private readonly hands = new Map<WeaponId, Entity>();

  constructor(app: AppBase, camera: Entity, assets: Awaited<ReturnType<typeof loadViewmodels>>) {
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
    this.beam = blade.findByName("blade") as Entity;
    const halo = (opacity: number) => {
      const mesh = this.beam.clone();
      const mat = new StandardMaterial();
      mat.useLighting = false;
      mat.emissive = new Color(0.04, 0.65, 1);
      mat.opacity = opacity;
      mat.blendType = BLEND_ADDITIVEALPHA;
      mat.depthWrite = false;
      mat.depthTest = false;
      mat.update();
      mesh.render!.material = mat;
      return mesh;
    };
    drawOnTop(blade);
    this.glow = halo(0.46);
    blade.addChild(this.glow);
    this.ribbon = new Mesh(app.graphicsDevice);
    const indices: number[] = [],
      colors: number[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = i * 2;
      if (i < 8) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      for (const opacity of [36, 145]) colors.push(255, 255, 255, Math.round(opacity * (1 - i / 8)));
    }
    this.ribbon.setPositions(this.points);
    this.ribbon.setColors32(new Uint8Array(colors));
    this.ribbon.setIndices(indices);
    this.ribbon.update();
    const trailMat = (this.glow.render!.material as StandardMaterial).clone();
    trailMat.opacity = 1;
    trailMat.opacityVertexColor = true;
    trailMat.opacityVertexColorChannel = "a";
    trailMat.cull = CULLFACE_NONE;
    trailMat.update();
    this.trail.addComponent("render", {
      meshInstances: [new MeshInstance(this.ribbon, trailMat)],
      castShadows: false,
    });
    this.trail.enabled = false;
    this.root.addChild(this.trail);
    this.root.addChild(saber);
    this.guns.set("lightsaber", saber);

    const saberHands = createHands("saber");
    this.arm = saberHands.findByName("right-arm") as Entity;
    saberHands.setLocalPosition(...GRIP.lightsaber);
    this.root.addChild(saberHands);
    this.hands.set("lightsaber", saberHands);

    const laser = new Entity("laser-holder");
    const laserPose = WEAPON_POSE.laser;
    laser.setLocalPosition(...laserPose.position);
    laser.setLocalEulerAngles(...laserPose.rotation);
    const gauntlets = createGauntlets();
    gauntlets.setLocalScale(laserPose.scale, laserPose.scale, laserPose.scale);
    laser.addChild(gauntlets);
    drawOnTop(gauntlets);
    this.root.addChild(laser);
    this.guns.set("laser", laser);

    const laserHands = createHands("suit");
    laserHands.setLocalPosition(...GRIP.laser);
    this.root.addChild(laserHands);
    this.hands.set("laser", laserHands);

    const beamMat = new StandardMaterial();
    beamMat.useLighting = false;
    beamMat.emissive = new Color(1, 0.28, 0.12);
    beamMat.emissiveIntensity = 3.4;
    beamMat.opacity = 0.82;
    beamMat.blendType = BLEND_ADDITIVEALPHA;
    beamMat.depthWrite = false;
    beamMat.depthTest = false;
    beamMat.update();
    this.beamFx = new Entity("repulsor-beam");
    for (const x of [0.07, -0.05]) {
      const ray = new Entity("beam-ray");
      ray.addComponent("render", { type: "cylinder", material: beamMat, castShadows: false });
      ray.setLocalPosition(x, -0.06, -1.15);
      ray.setLocalEulerAngles(90, 0, 0);
      ray.setLocalScale(0.018, 2.2, 0.018);
      this.beamFx.addChild(ray);
    }
    this.beamFx.enabled = false;
    this.root.addChild(this.beamFx);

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

  private shown = "";
  private custom = new Map<ArmId, ReturnType<typeof buildArm>>();
  show(weaponType: string) {
    if (this.shown === weaponType) return;
    this.shown = weaponType;
    if (weaponType !== "lightsaber") this.trail.enabled = false;
    if (weaponType !== "laser") this.beamFx.enabled = false;
    for (const [id, gun] of this.guns) gun.enabled = id === weaponType;
    for (const [id, hand] of this.hands) hand.enabled = id === weaponType;
    for (const arm of this.custom.values()) arm.root.enabled = false;
    if (customArm(weaponType)) {
      let arm = this.custom.get(weaponType);
      if (!arm) {
        arm = buildArm(weaponType);
        this.custom.set(weaponType, arm);
        this.root.addChild(arm.root);
        arm.root.setLocalScale(0.0017, 0.0017, 0.0017);
      }
      arm.root.enabled = true;
    }
  }
  animateArm(progress: number, kick: number, aspect: number, reduced: boolean) {
    if (!customArm(this.shown)) return false;
    this.custom.get(this.shown)!.update(progress, kick, aspect, reduced);
    return true;
  }

  muzzle() {
    if (customArm(this.shown)) return this.custom.get(this.shown)!.muzzle.getPosition().clone();
    const point = tips[this.shown as GunId];
    if (point) return this.root.getWorldTransform().transformPoint(point, new Vec3());
  }
  setBeam(active: boolean) {
    this.beamFx.enabled = active;
  }

  kick(amount: number) {
    const recoil = Math.max(0, amount);
    this.root.setLocalPosition(0, -recoil * 0.03, recoil * 0.05);
    this.root.setLocalEulerAngles(-recoil * 8, 0, 0);
  }
}
