import {
  ADDRESS_REPEAT,
  Color,
  StandardMaterial,
  Vec2,
  type AppBase,
  type Texture,
} from "playcanvas";
import { loadTexture } from "./assets";

export type SurfaceMaps = {
  color: Texture;
  normal: Texture;
  roughness: Texture;
};

export async function loadSurface(app: AppBase, name: string): Promise<SurfaceMaps> {
  const [color, normal, roughness] = await Promise.all([
    loadTexture(app, `/textures/${name}/color.jpg`),
    loadTexture(app, `/textures/${name}/normal.jpg`),
    loadTexture(app, `/textures/${name}/roughness.jpg`),
  ]);
  for (const texture of [color, normal, roughness]) {
    texture.addressU = ADDRESS_REPEAT;
    texture.addressV = ADDRESS_REPEAT;
  }
  return { color, normal, roughness };
}

export function surfaceMaterial(maps: SurfaceMaps, tiling = 1, extras: Partial<StandardMaterial> = {}) {
  const mat = new StandardMaterial();
  mat.diffuse = new Color(1, 1, 1);
  mat.diffuseMap = maps.color;
  mat.normalMap = maps.normal;
  mat.glossMap = maps.roughness;
  mat.glossInvert = true;
  mat.useMetalness = true;
  mat.metalness = 0.04;
  mat.diffuseMapTiling = new Vec2(tiling, tiling);
  mat.normalMapTiling = new Vec2(tiling, tiling);
  mat.glossMapTiling = new Vec2(tiling, tiling);
  Object.assign(mat, extras);
  mat.update();
  return mat;
}
