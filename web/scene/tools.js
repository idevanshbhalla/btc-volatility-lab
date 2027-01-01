// Small helpers shared by the things on the desk.
import * as T from "../vendor/three.js";

export const V = (x, y, z) => new T.Vector3(x, y, z);
export const BONE = "#f6efe4", INK = "#1c1004";

export const add = (parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) => {
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
};

/** A picture drawn in code, to print on an object. */
export function print(width, height, draw) {
  const c = document.createElement("canvas"); c.width = width; c.height = height;
  draw(c.getContext("2d"), width, height);
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

/** The same row of numbers every time, so things lie a little untidy but never change between visits. */
export const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
