import { BLEND_NORMAL, Color, Entity, Mesh, MeshInstance, StandardMaterial, type AppBase } from "playcanvas";
import { monsters, type Kind } from "../rules";
type Breed = Exclude<Kind, "boss" | "mimic" | "dredger">;
type Point = [number, number, number];
type Attack = { duration: number; at: number; swipe?: boolean };
type State = {
  broken?: boolean;
  latched?: number;
  health: number;
  action?: Attack;
  rest?: number;
  flinch?: number;
};
const black = 0x161323,
  bone = 0xffe4a6,
  blood = 0x951e36,
  steel = 0x495670;
const palettes = {
  crawler: [0x818dc9, 0x283445, 0xa2fcff],
  leech: [0xd8557a, 0x45112b, 0xffc48b],
  stalker: [0x66537e, 0x231a38, 0xea95ff],
  walker: [0xb8c998, 0x314754, 0xffb132],
  runner: [0xc86356, 0x491e33, 0xff5426],
  brute: [0xad7258, 0x442d32, 0xff9d14],
  plated: [0x7eaea8, 0x1d3555, 0x49dcff],
  howler: [0xb983a0, 0x492448, 0xff2689],
  spitter: [0x8ebf92, 0x214447, 0x2bfff3],
  volatile: [0x8da742, 0x635328, 0xbbff10],
} as const;
// Bake the colored facets of each moving body part into a single draw.
class Facets {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  triangle(a: Point, b: Point, c: Point, color: number) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      u = c[0] - a[0],
      v = c[1] - a[1],
      w = c[2] - a[2];
    const nx = y * w - z * v,
      ny = z * u - x * w,
      nz = x * v - y * u;
    const length = Math.hypot(nx, ny, nz);
    if (!length) return;
    // Vertex colors are linear. Bake soft sky and edge light into the facets.
    const shade = 0.49 + 0.46 * Math.max(0, (ny + 0.46 * nx + 0.23 * nz) / length);
    const channel = (c: number) => Math.round(255 * (c / 255) ** 1.95 * shade);
    const rgb = [channel(color >> 16), channel((color >> 8) & 255), channel(color & 255)];
    for (const p of [a, b, c]) {
      this.positions.push(...p);
      this.normals.push(nx / length, ny / length, nz / length);
      this.colors.push(...rgb, 255);
    }
  }
  // Beveled tapered sections. Lean offsets the top ring relative to the base.
  form(
    color: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    h: number,
    rz: number,
    taper = 1,
    lean = 0,
    depth = 0,
    n = 8,
    bevel = 0.18,
  ) {
    const point = (i: number, t: number, r: number): Point => {
      const angle = ((i + 0.5) * Math.PI * 2) / n;
      return [
        x + lean * (t - 0.5) + Math.sin(angle) * rx * r,
        y + h * (t - 0.5),
        z + depth * (t - 0.5) + Math.cos(angle) * rz * r,
      ];
    };
    let base = [0, 0];
    for (const top of [
      [0, 0.7],
      [bevel, 1],
      [1 - bevel, taper],
      [1, taper * 0.65],
      [1, 0],
    ]) {
      for (let i = 0; i < n; i++) {
        const a = point(i, base[0], base[1]),
          b = point(i + 1, base[0], base[1]),
          c = point(i + 1, top[0], top[1]),
          d = point(i, top[0], top[1]);
        this.triangle(a, b, c, color);
        this.triangle(a, c, d, color);
      }
      base = top;
    }
  }
}
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export function attackPose(action: Attack, clock: number) {
  const remaining = action.at - clock;
  const wind = ease((1 - remaining / action.duration) / 0.72);
  const strike = ease(1 - remaining / (action.duration * 0.28));
  const follow = 1 - ease(-remaining / 0.36);
  return { load: wind * (1 - strike), hit: strike * follow };
}
// Solve for a planted ankle using the two segment lengths in the rig.
export function legPose(y: number, z: number) {
  const upper = 0.385,
    lower = 0.371;
  const bend = Math.acos(
    Math.max(-1, Math.min(1, (y * y + z * z - upper * upper - lower * lower) / (2 * upper * lower))),
  );
  const hip = -Math.atan2(z, y) - Math.atan2(lower * Math.sin(bend), upper + lower * Math.cos(bend));
  return { hip: (hip * 180) / Math.PI, knee: (bend * 180) / Math.PI };
}
export class InfectedModels {
  private meshes = new Map<string, Mesh>();
  private paint = new StandardMaterial();
  private shadow = new StandardMaterial();
  constructor(private app: AppBase) {
    const m = this.paint;
    m.diffuse = new Color(0.98, 0.98, 0.98);
    m.diffuseVertexColor = true;
    m.emissive = new Color(0.48, 0.48, 0.48);
    m.emissiveVertexColor = true;
    m.gloss = 0.12;
    m.update();
    const shade = this.shadow;
    shade.useLighting = false;
    shade.diffuse = new Color(0, 0, 0);
    shade.emissive = new Color(0.015, 0.01, 0.035);
    shade.blendType = BLEND_NORMAL;
    shade.opacityVertexColor = true;
    shade.opacityVertexColorChannel = "a";
    shade.depthWrite = false;
    shade.update();
    const mesh = new Mesh(app.graphicsDevice);
    const pos: number[] = [],
      rgba: number[] = [];
    for (let i = 0; i < 16; i++) {
      pos.push(0, 0, 0);
      for (const angle of [i, i + 1])
        pos.push(0.62 * Math.sin((angle * Math.PI) / 8), 0, 0.48 * Math.cos((angle * Math.PI) / 8));
      rgba.push(0, 0, 0, 175, 0, 0, 0, 0, 0, 0, 0, 0);
    }
    mesh.setPositions(pos);
    mesh.setColors32(rgba);
    mesh.update();
    mesh.incRefCount();
    this.meshes.set("shadow", mesh);
    app.once("destroy", () => {
      for (const mesh of this.meshes.values()) {
        mesh.decRefCount();
        if (!mesh.refCount) mesh.destroy();
      }
      m.destroy();
      shade.destroy();
    });
  }
  create(kind: Breed, id: string) {
    const seed = [...id].reduce((n, c) => (31 * n + c.charCodeAt(0)) >>> 0, 0);
    const phase = (seed % 37) * 2.4,
      side = seed % 2 ? 1 : -1;
    const crawler = kind === "crawler",
      stalker = kind === "stalker",
      leech = kind === "leech";
    const brute = kind === "brute",
      runner = kind === "runner",
      plate = kind === "plated",
      howl = kind === "howler",
      acid = kind === "spitter",
      bomb = kind === "volatile";
    const variant = kind === "walker" ? seed % 3 : 0;
    const [skin, cloth, glow] = palettes[kind];
    const coat = [cloth, 0x733846, 0x79632a][variant];
    const bulk = brute ? 1.17 : plate ? 1.15 : runner || howl ? 0.84 : 1;
    const root = new Entity(kind);
    this.app.root.addChild(root);
    const shape = monsters[kind];
    root.setLocalScale(shape.width, shape.height, shape.width);
    const part = (
      parent: Entity,
      name: string,
      x: number,
      y: number,
      z: number,
      draw: (f: Facets["form"]) => void,
    ) => {
      const e = new Entity(name);
      parent.addChild(e);
      e.setLocalPosition(x, y, z);
      const key = kind + variant + name;
      let geometry = this.meshes.get(key);
      if (!geometry) {
        const data = new Facets();
        draw(data.form.bind(data));
        geometry = new Mesh(this.app.graphicsDevice);
        geometry.setPositions(data.positions);
        geometry.setNormals(data.normals);
        geometry.setColors32(data.colors);
        geometry.update();
        geometry.incRefCount();
        this.meshes.set(key, geometry);
      }
      e.addComponent("render", {
        meshInstances: [new MeshInstance(geometry, this.paint, e)],
        castShadows: false,
      });
      return e;
    };
    const shadow = new Entity("contact");
    root.addChild(shadow);
    shadow.setLocalPosition(0, 0.028, 0);
    shadow.addComponent("render", {
      meshInstances: [new MeshInstance(this.meshes.get("shadow")!, this.shadow, shadow)],
      castShadows: false,
    });
    const hips = part(root, "pelvis", 0, 0.86, 0, (f) => {
      f(black, 0, 0, 0, 0.23, 0.23, 0.17);
      f(steel, 0, 0.06, 0, 0.24, 0.065, 0.18);
      f(bone, 0, 0.06, 0.175, 0.06, 0.05, 0.02);
    });
    const chest = part(hips, "ribs", 0, 0.07, 0, (f) => {
      f(coat, 0, 0.31, 0, 0.2, 0.61, 0.155, 1.42);
      f(skin, 0, 0.64, 0.045, 0.105, 0.23, 0.11);
      for (const side of [-1, 1]) {
        if (crawler)
          for (let i = 0; i < 4; i++)
            f(i % 2 ? glow : bone, side * 0.18, 0.3 + i * 0.09, -0.18, 0.05, 0.12, 0.27, 0.55, side * 0.06);
        if (stalker) {
          f(black, side * 0.24, 0.57, -0.08, 0.14, 0.45, 0.19, 0.5, side * 0.18);
          f(glow, side * 0.32, 0.78, -0.08, 0.035, 0.25, 0.04, 0.25, side * 0.09);
        }
        if (leech)
          for (let i = 0; i < 3; i++)
            f(i === 1 ? glow : blood, side * 0.19, 0.24 + i * 0.14, 0.055, 0.105, 0.16, 0.13);
      }
      {
        f(blood, 0.045, 0.39, 0.155, 0.135, 0.31, 0.074, 0.8, 0.055);
        for (const s of [-1, 1])
          for (let i = 0; i < 3; i++)
            f(i === 1 ? glow : bone, s * 0.123, 0.29 + i * 0.078, 0.203, 0.095, 0.041, 0.021, 1, s * 0.035);
        for (let j = 0; j < 4; j++)
          f(coat, (j - 1.5) * 0.091, 0.063, 0.127, 0.017, 0.19 + 0.06 * (j % 2), 0.04, 3);
      }
      if (variant === 1 || runner) {
        f(0x981e2d, 0, 0.598, 0.041, 0.239, 0.113, 0.202);
        f(0xd43d2b, 0.14, 0.53, 0.18, 0.088, 0.194, 0.052, 0.9, -0.1);
      }
      if (brute || runner)
        for (let i = 0; i < 4; i++)
          f(brute ? bone : glow, 0, 0.29 + i * 0.135, -0.235, 0.064, 0.29, 0.086, 0.04, 0, -0.25, 5);
      if (variant === 2) f(glow, 0, 0.23, 0, 0.252, 0.047, 0.201);
    });
    chest.setLocalScale(bulk, 1, 1);
    const vest = plate
      ? part(chest, "vest", 0, 0, 0, (f) => {
          f(steel, 0, 0.38, 0.025, 0.34, 0.5, 0.23, 1.14);
          for (let i = 0; i < 3; i++) f(0x376aaa, 0, 0.23 + i * 0.12, 0.218, 0.26 + i * 0.025, 0.105, 0.076);
          f(glow, 0, 0.47, 0.292, 0.13, 0.032, 0.018);
        })
      : undefined;
    const head = part(chest, "skull", 0, 0.72, 0.085, (f) => {
      f(skin, 0, 0.13, 0.04, 0.197, 0.344, 0.17, 1.07);
      if (leech) {
        f(black, 0, -0.016, 0.21, 0.15, 0.26, 0.15);
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5;
          f(bone, 0.112 * Math.cos(a), 0.104 * Math.sin(a), 0.317, 0.028, 0.055, 0.076);
        }
      }
      if (stalker) f(cloth, 0, 0.272, -0.02, 0.245, 0.31, 0.204, 0.76);
      f(black, 0, 0.096, 0.184, 0.183, 0.108, 0.045);
      for (const s of [-1, 1]) {
        if (plate) {
          f(0x122643, s * 0.162, 0.019, 0.18, 0.052, 0.169, 0.061);
          f(glow, s * 0.074, 0.093, 0.226, 0.09, 0.024, 0.024);
          f(steel, s * 0.198, 0.095, 0.012, 0.041, 0.149, 0.077);
        } else if (bomb) {
          f(black, s * 0.087, 0.1, 0.202, 0.091, 0.171, 0.053);
          f(glow, s * 0.087, 0.1, 0.243, 0.059, 0.103, 0.033);
          f(steel, s * 0.147, -0.037, 0.195, 0.077, 0.132, 0.081);
        } else {
          f(glow, s * 0.083, 0.099, 0.224, 0.059, 0.046, 0.018, 1, s * 0.05);
          f(0xfffac4, s * 0.075, 0.096, 0.241, 0.012, 0.035, 0.006);
          if (howl) f(black, s * 0.131, 0.232, 0.051, 0.046, 0.285, 0.078, 0.05, s * 0.14, -0.079, 5);
          if (runner)
            for (let j = 0; j < 3; j++)
              f(
                0xff4c1c,
                s * (0.191 + j * 0.022),
                0.11 + j * 0.064,
                -0.06,
                0.052,
                0.114,
                0.145,
                0.08,
                s * 0.084,
                -0.245,
                5,
              );
        }
        f(skin, s * 0.138, 0.028, 0.165, 0.053, 0.079, 0.043, 1, s * 0.035);
        f(bone, s * 0.096, -0.017, 0.19, 0.012, 0.105, 0.022, 2, 0, 0, 5);
      }
      if (bomb || acid) {
        f(bomb ? black : 0x19594d, 0, -0.004, 0.201, 0.125, 0.153, 0.128, 1, 0, 0, 8, 0.31);
        f(bomb ? steel : glow, 0, -0.004, 0.296, 0.093, 0.129, 0.065);
        f(black, 0, -0.004, 0.337, 0.063, 0.076, 0.038);
      }
      if (brute)
        for (const s of [-1, 1])
          f(bone, s * 0.139, -0.04, 0.24, 0.047, 0.176, 0.043, 0.06, s * 0.045, 0.04, 6);
      f(black, 0, 0.033, 0.206, 0.036, 0.049, 0.02, 0.4);
      f(blood, 0, -0.032, 0.096, 0.121, 0.104, 0.079);
      for (let i = -2; i <= 2; i++) f(bone, i * 0.031, -0.023, 0.208, 0.015, 0.04, 0.014);
      if (plate || variant === 2) {
        f(plate ? steel : coat, 0, 0.249, 0.015, 0.237, 0.194, 0.202, 0.79);
        f(plate ? 0x487aba : glow, 0, 0.179, 0.041, 0.253, 0.045, 0.251);
      } else if (runner || variant === 1) {
        for (let i = 0; i < 5; i++)
          f(glow, 0, 0.298, 0.131 - i * 0.07, 0.046, 0.14 + 0.075 * Math.sin(i), 0.055, 0.08, 0, -0.095, 5);
      } else if (brute) {
        f(black, 0, 0.209, 0.06, 0.22, 0.075, 0.178);
        f(glow, 0, 0.218, 0.222, 0.055, 0.05, 0.024);
      } else
        for (let i = 0; i < 3; i++)
          f(i === 1 ? blood : 0x642138, (i - 1) * 0.088, 0.271, -0.017, 0.073, 0.106, 0.13);
    });
    head.setLocalScale(1 / bulk, 1, 1);
    const jaw = part(head, "jaw", 0, 0.003, 0.03, (f) => {
      if (howl) f(glow, 0, -0.059, 0.103, 0.068, 0.141, 0.047);
      if (plate || brute) f(steel, 0, -0.116, 0.076, 0.164, 0.072, 0.148);
      f(skin, 0, -0.083, 0.06, 0.131, 0.092, 0.126);
      for (let i = -2; i <= 2; i++) f(bone, i * 0.039, -0.036, 0.158, 0.018, 0.055, 0.018, 0.35);
    });
    const lungs =
      acid || bomb || howl
        ? part(chest, "sacs", 0, 0.42, 0, (f) => {
            for (const s of [-1, 1]) {
              if (howl) {
                for (let i = 0; i < 4; i++) {
                  const h = 0.14 + i * 0.115;
                  f(
                    i % 2 ? glow : 0xae326d,
                    s * (0.26 + i * 0.08),
                    h,
                    0,
                    0.089,
                    0.45,
                    0.085,
                    0.15,
                    s * (0.39 + i * 0.036),
                    -0.12,
                    5,
                  );
                }
              } else
                for (let i = 0; i < 3; i++) {
                  const r = (bomb ? 0.209 : 0.139) - i * 0.022;
                  const x = s * (0.29 - i * 0.048),
                    y = 0.1 + i * 0.139;
                  f(0x284530, x, y, -0.045, r, r * 2.3, r, 0.86, 0, 0, 7, 0.37);
                  f(glow, x, y, r * 0.68, r * 0.74, r * 1.64, r * 0.41, 0.88, 0, 0, 7, 0.38);
                  f(0xf9ffba, x - 0.023, y + 0.04, r * 1.04, 0.027, 0.055, 0.014);
                }
            }
            if (bomb || acid)
              f(
                glow,
                0,
                acid ? 0.19 : -0.146,
                0.218,
                acid ? 0.102 : 0.238,
                acid ? 0.14 : 0.42,
                0.15,
                1,
                0,
                0,
                8,
                0.36,
              );
          })
        : undefined;
    const limbs = [-1, 1].map((s) => {
      const thigh = part(hips, "leg" + s, s * 0.116, 0, 0, (f) =>
        f(coat, 0, -0.19, 0, 0.098, 0.45, 0.116, 1.13),
      );
      const shin = part(thigh, "shin" + s, 0, -0.385, 0, (f) => {
        f(variant === 1 && s === 1 ? skin : black, 0, -0.18, 0, 0.075, 0.411, 0.088, 1.23);
        f(plate ? steel : coat, 0, -0.045, 0.051, 0.087, 0.145, 0.076);
      });
      const boot = part(shin, "boot" + s, 0, -0.371, 0, (f) => {
        f(black, 0, 0, 0.05, 0.106, 0.153, 0.167);
        f(steel, 0, -0.054, 0.05, 0.105, 0.046, 0.17);
      });
      const arm = part(chest, "arm" + s, s * 0.314, 0.536, 0, (f) => {
        f(skin, 0, -0.177, 0, 0.077, 0.39, 0.079, 1.24);
        f(coat, 0, -0.038, 0, 0.129, 0.213, 0.134);
        if (runner || howl) f(black, 0, -0.195, 0, 0.097, 0.13, 0.1);
        if (plate || brute) {
          f(plate ? 0x436591 : steel, 0, 0.01, 0, 0.162, 0.232, 0.197, 0.91);
          f(glow, 0, -0.04, 0, 0.167, 0.046, 0.207);
          if (brute)
            for (let i = -1; i <= 1; i++)
              f(bone, s * 0.093, 0.156, i * 0.095, 0.043, 0.205, 0.052, 0.01, s * 0.106, 0, 5);
        }
      });
      const fore = part(arm, "fore" + s, 0, -0.344, 0, (f) => {
        const r = brute ? 0.137 : plate ? 0.117 : 0.08;
        f(plate ? steel : skin, 0, -0.163, 0, r, 0.374, r, 1.16);
        f(brute ? black : coat, 0, -0.264, 0, r * 1.14, 0.092, r * 1.14);
        f(brute ? steel : skin, 0, -0.38, 0.018, r * 1.15, 0.19, r * 1.23);
        for (let j = -1; j <= 1; j++)
          f(
            runner ? bone : brute ? glow : blood,
            j * r * 0.65,
            -0.487,
            0.054,
            r * 0.24,
            runner ? 0.36 : 0.119,
            0.031,
            1.16,
            j * 0.024,
            -0.058,
            5,
          );
      });
      return { s, thigh, shin, boot, arm, fore };
    });
    let walk = phase,
      pace = 0,
      previous: Attack | undefined,
      lastHp = Infinity,
      recoil = -1,
      fall = -1;
    function animate(t: number, state?: State, distance = 0, dt = 0, reduced = false) {
      if (!state && fall < 0) fall = t;
      if (state) {
        if (vest && state.broken) vest.enabled = false;
        if (lastHp !== Infinity && state.health < lastHp) recoil = t;
        lastHp = state.health;
        if (state.action) previous = state.action;
        else if (previous && previous.at > t) {
          previous = undefined;
          recoil = t;
        }
      }
      const dying = fall >= 0 ? ease((t - fall) / 0.69) : 0;
      const sink = fall >= 0 ? ease((t - fall - 0.8) / 0.4) : 0;
      const { load, hit } = previous ? attackPose(previous, t) : { load: 0, hit: 0 };
      const special = previous && !previous.swipe;
      const slam = brute && special,
        sprint = runner && special;
      const cry = howl && special,
        spit = acid && special;
      const swing = slam || sprint || cry || spit ? 0 : hit;
      const flinch = Math.max(0, 1 - (t - recoil) / 0.23, clamp(((state?.flinch ?? 0) - t) / 0.24));
      const resting = (state?.rest ?? 0) > t;
      const speed = Math.min(1, distance / Math.max(0.001, dt * 0.78));
      pace += (speed - pace) * (1 - Math.exp(-dt * 16));
      walk += Math.min(distance, 0.17) * (crawler ? 7 : runner ? 5.6 : brute ? 3.85 : 4.95);
      const stride = pace * (1 - flinch) * (1 - dying) * (1 - load);
      const step = Math.sin(walk) * stride;
      const breath = Math.sin(t * (bomb ? 4 : 2.8) + phase);
      const tilt = side * (reduced ? 0.4 : 1);
      const lunge = hit * (slam ? 37 : spit ? 23 : cry ? -20 : runner ? 7 : 14);
      const slump = resting ? 16 * ease(((state?.rest ?? 0) - t) / 0.21) * (1 - flinch) * (1 - hit) : 0;
      const stagger = kind === "walker" ? Math.max(0, step * side) : 0;
      const sway = stalker ? 17 : crawler ? 11 : bomb ? 10 : plate ? 2 : howl ? 8 : 5;
      const hunch = crawler
        ? 38
        : stalker
          ? 16
          : leech
            ? state?.latched
              ? 31 + (reduced ? 0 : Math.sin(t * 18) * 6)
              : 14 + load * 12
            : runner
              ? 19
              : brute
                ? 12
                : acid
                  ? 14
                  : plate
                    ? 2
                    : 6;
      const tremor = howl && !reduced ? Math.sin(t * 32) * load * 7 : 0;
      const hipY = 0.829 - (runner ? 0.084 : 0.052) * step * step - 0.084 * load - 0.065 * hit;
      shadow.setLocalScale(1 - sink, 1, 1 - sink);
      hips.setLocalPosition(0.035 * step, hipY - 0.654 * dying - 0.45 * sink, dying * -0.19);
      hips.setLocalEulerAngles(-89 * dying, step * 9, side * 14 * dying);
      chest.setLocalEulerAngles(
        hunch + 7 * stagger + 2 * breath + slump + lunge + (sprint ? 19 : -17) * load - 21 * flinch,
        -17 * step + side * (26 * load - 22 * swing),
        tilt * (4 + 3 * breath + 13 * flinch) - sway * step,
      );
      head.setLocalEulerAngles(
        -5 - load * 19 - 23 * flinch - 21 * (cry ? hit : 0) + 26 * dying,
        step * 9 + tilt * breath * 5 + tremor,
        -tilt * (8 + breath * 4),
      );
      jaw.setLocalEulerAngles(
        (acid || howl ? 14 : 6) + 5 * breath + load * 25 + hit * (cry ? 52 : 23) + flinch * 20,
        0,
        0,
      );
      if (lungs) {
        const size = 1 + breath * 0.045 + load * (howl ? 0.48 : 0.28) + hit * (cry ? 0.58 : -0.1);
        lungs.setLocalScale(size, size, size);
      }
      for (const { s, thigh, shin, boot, arm, fore } of limbs) {
        const swingLeg = s * step;
        const lift = Math.max(0, s * Math.cos(walk)) * stride;
        const angles = legPose(
          hipY - 0.078 - lift * (runner ? 0.206 : 0.112),
          swingLeg * (runner ? 0.325 : 0.264),
        );
        thigh.setLocalEulerAngles(angles.hip - 19 * dying, 0, s * (4 + load * 10));
        shin.setLocalEulerAngles(angles.knee + dying * 28, 0, 0);
        boot.setLocalEulerAngles(-angles.hip - angles.knee + lift * 19, 0, 0);
        const active = s === side;
        const reach = slam
          ? 164 * load + 49 * hit
          : cry
            ? 65 * (load + hit)
            : spit
              ? 29 * load
              : sprint
                ? -48 * load + 75 * hit
                : active
                  ? 31 * load + 94 * swing
                  : -19 * load + 25 * swing;
        const pump = swingLeg * (crawler ? 56 : leech ? 34 : runner ? 49 : bomb ? 9 : 19) * (1 - hit);
        const guard =
          (1 - load - hit) * (kind === "walker" && active ? 44 : plate && !active ? 52 : acid ? 17 : 0);
        arm.setLocalEulerAngles(
          (brute ? -6 : runner ? -18 : active ? 21 : 4) + pump - guard - reach - flinch * 26 + dying * 41,
          0,
          s * ((bomb ? 24 : 10) + (cry ? 61 * load : (active ? 45 : 15) * load) + dying * 33),
        );
        fore.setLocalEulerAngles(
          -(runner ? 65 : brute ? 17 : active ? 43 : 24) - load * 23 + (active ? 32 * swing : 0) + breath * 6,
          0,
          s * 5,
        );
      }
    }
    return { root, animate };
  }
}
