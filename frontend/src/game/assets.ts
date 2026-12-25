import type { AppBase, Asset, ContainerResource, Texture } from "playcanvas";

export function loadAsset<T extends "texture" | "container" | "audio">(
  app: AppBase,
  url: string,
  type: T,
) {
  return new Promise<Asset<T>>((resolve, reject) => {
    app.assets.loadFromUrl(url, type, (error, asset) => {
      if (error || !asset) reject(new Error(error ?? `Failed to load ${url}`));
      else resolve(asset as Asset<T>);
    });
  });
}

export async function loadTexture(app: AppBase, url: string) {
  const asset = await loadAsset(app, url, "texture");
  return asset.resource as Texture;
}

export async function loadContainer(app: AppBase, url: string) {
  const asset = await loadAsset(app, url, "container");
  return asset.resource as ContainerResource;
}
