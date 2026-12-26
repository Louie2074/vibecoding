import { BoundingBox, Color, Entity, StandardMaterial, type AppBase, type ContainerResource } from "playcanvas";
import { loadContainer } from "./assets";

export const CHARACTER_IDS = [
  "graham",
  "meghan",
  "ben",
  "doug",
  "louis",
  "aiden",
  "epstein",
  "zombie-a",
  "zombie-b",
  "zombie-c",
] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

export const ZOMBIE_SCALE: Record<string, number> = {
  "zombie-a": 0.68,
  "zombie-b": 0.75,
  "zombie-c": 0.66,
};

export async function loadCharacters(app: AppBase) {
  const entries = await Promise.all(
    CHARACTER_IDS.map(async (id) => [id, await loadContainer(app, `/models/characters/${id}.glb`)] as const),
  );
  return Object.fromEntries(entries) as Record<CharacterId, ContainerResource>;
}

function playIdle(entity: Entity, model: ContainerResource) {
  const idle =
    model.animations.find(
      (asset) => /idle_neutral/i.test(asset.name) || /idle_neutral/i.test(asset.resource?.name ?? ""),
    ) ??
    model.animations.find(
      (asset) => /(^|\|)idle$/i.test(asset.name) || /^idle$/i.test(asset.resource?.name ?? ""),
    );
  if (!idle?.resource) return;
  entity.addComponent("anim", { activate: true });
  entity.anim?.addLayer("base");
  entity.anim?.assignAnimation("idle", idle.resource);
  entity.anim?.baseLayer?.play("idle");
}

function paintCharacter(entity: Entity) {
  for (const render of entity.findComponents("render")) {
    for (const mesh of render.meshInstances) {
      const material = mesh.material;
      if (!(material instanceof StandardMaterial)) continue;
      material.metalness = 0;
      material.gloss = 0.28;
      material.update();
    }
  }
}

export function createPerson(
  app: AppBase,
  id: CharacterId,
  models: Record<CharacterId, ContainerResource>,
  options: { scale?: number } = {},
) {
  const model = models[id];
  const entity = model.instantiateRenderEntity({ castShadows: true, receiveShadows: true });
  entity.name = id;
  const scale = options.scale ?? ZOMBIE_SCALE[id] ?? (id === "epstein" ? 1.12 : 1);
  entity.setLocalScale(scale, scale, scale);
  if (id.startsWith("zombie-")) {
    entity.addComponent("anim", { activate: true });
    const layer = entity.anim!.addLayer("base")!;
    for (const [state, pattern] of Object.entries({
      walk: /[|]walk$/i,
      attack: /(punch|attack)$/i,
      hurt: /hit/i,
      death: /(death|defeat)$/i,
      idle: /[|]idle$/i,
    })) {
      const clip = model.animations.find(
        (a) => pattern.test(a.resource?.name ?? "") || pattern.test(a.name),
      )?.resource;
      if (clip) layer.assignAnimation(state, clip, 1, state === "walk" || state === "idle");
    }
    layer.play("walk");
  } else playIdle(entity, model);
  paintCharacter(entity);
  app.root.addChild(entity);
  offsets.set(entity, groundOffset(entity));
  return entity;
}

const offsets = new WeakMap<Entity, number>();

export function groundedY(entity: Entity) {
  return offsets.get(entity) ?? 0;
}

function groundOffset(entity: Entity) {
  const bounds = new BoundingBox();
  let started = false;
  for (const render of entity.findComponents("render")) {
    for (const mesh of render.meshInstances) {
      if (!started) {
        bounds.copy(mesh.aabb);
        started = true;
      } else {
        bounds.add(mesh.aabb);
      }
    }
  }
  if (!started) return 0;
  const height = bounds.getMax().y - bounds.getMin().y;
  return height > 0.4 && height < 4 ? -bounds.getMin().y : 0;
}

export function createSaberPickup(app: AppBase) {
  const root = new Entity("lightsaber-pickup");
  const hiltMat = new StandardMaterial();
  hiltMat.diffuse = new Color(0.2, 0.22, 0.24);
  hiltMat.metalness = 0.65;
  hiltMat.update();
  const bladeMat = new StandardMaterial();
  bladeMat.diffuse = new Color(0.35, 0.9, 1);
  bladeMat.emissive = new Color(0.25, 0.85, 1);
  bladeMat.emissiveIntensity = 2.6;
  bladeMat.update();
  const hilt = new Entity("hilt");
  hilt.addComponent("render", { type: "cylinder", material: hiltMat, castShadows: true });
  hilt.setLocalPosition(0, 0.12, 0);
  hilt.setLocalScale(0.05, 0.18, 0.05);
  root.addChild(hilt);
  const blade = new Entity("blade");
  blade.addComponent("render", { type: "cylinder", material: bladeMat, castShadows: false });
  blade.setLocalPosition(0, 0.62, 0);
  blade.setLocalScale(0.04, 0.82, 0.04);
  root.addChild(blade);
  app.root.addChild(root);
  return root;
}

export function createPickup(app: AppBase, color: Color) {
  const root = new Entity("pickup");
  const mat = new StandardMaterial();
  mat.diffuse = color;
  mat.emissive = color;
  mat.gloss = 0.4;
  mat.update();
  const gun = new Entity("gun");
  gun.addComponent("render", { type: "box", material: mat, castShadows: true });
  gun.setLocalPosition(0, 0.18, 0);
  gun.setLocalScale(0.55, 0.12, 0.12);
  root.addChild(gun);
  const grip = new Entity("grip");
  grip.addComponent("render", { type: "box", material: mat, castShadows: true });
  grip.setLocalPosition(-0.12, 0.06, 0);
  grip.setLocalScale(0.1, 0.18, 0.08);
  root.addChild(grip);
  app.root.addChild(root);
  return root;
}

export function createBossShot(app: AppBase, blood = false) {
  const mat = new StandardMaterial();
  mat.diffuse = new Color(1, 0.45, 0.08);
  mat.emissive = blood ? new Color(0.92, 0.01, 0.08) : new Color(1, 0.55, 0.12);
  if (blood) mat.diffuse = mat.emissive;
  mat.emissiveIntensity = 2.4;
  mat.update();
  const entity = new Entity(blood ? "blood" : "boss-shot");
  entity.addComponent("render", { type: "sphere", material: mat, castShadows: false });
  entity.setLocalScale(0.42, 0.42, 0.42);
  app.root.addChild(entity);
  return entity;
}

export function zombieId(id: string): CharacterId {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash + id.charCodeAt(i) * (i + 1)) % 997;
  return (["zombie-a", "zombie-b", "zombie-c"] as const)[hash % 3];
}
