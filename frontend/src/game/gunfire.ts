import {
  BLEND_NORMAL,
  Color,
  CULLFACE_NONE,
  Entity,
  Mesh,
  MeshInstance,
  StandardMaterial,
  Vec3,
  type AppBase,
} from "playcanvas";
import type { Campaign } from "../Campaign";

type Shot = NonNullable<ReturnType<Campaign["fire"]>>;
type Particle = {
  p: Vec3;
  v: Vec3;
  age: number;
  life: number;
  r: number;
  color: number;
  kind: "blood" | "spark" | "case" | "smoke" | "stain";
};
type Volley = { weapon: string; origin: Vec3; ends: Vec3[]; age: number; color: number; rail: boolean };
const rand = () => Math.random() * 2 - 1;
const warm = 0xffb328,
  ice = 0x45eaff;
const linear = Array.from({ length: 256 }, (_, i) => Math.round(255 * (i / 255) ** 2.2));

// One depth-tested transparent mesh for all trails, flashes and debris.
export class Gunfire {
  private root = new Entity("gunfire");
  private mesh: Mesh;
  private particles: Particle[] = [];
  private volleys: Volley[] = [];
  private positions: number[] = [];
  private colors: number[] = [];
  // Reuse scratch vectors when tessellating the short-lived particle sprites.
  private edge = new Vec3();
  private scratch = new Vec3();
  private corners = [new Vec3(), new Vec3(), new Vec3(), new Vec3()];
  private right = new Vec3();
  private up = new Vec3();
  private eye = new Vec3();
  private dropStart = new Vec3();
  private dropEnd = new Vec3();
  private raining = false;
  constructor(app: AppBase) {
    const mat = new StandardMaterial();
    mat.useLighting = false;
    mat.diffuse = new Color(0, 0, 0);
    mat.emissive = new Color(1, 1, 1);
    mat.emissiveVertexColor = true;
    mat.opacityVertexColor = true;
    mat.opacityVertexColorChannel = "a";
    mat.blendType = BLEND_NORMAL;
    mat.cull = CULLFACE_NONE;
    mat.depthWrite = false;
    mat.update();
    this.mesh = new Mesh(app.graphicsDevice);
    this.mesh.clear(true, false, 6144);
    // PlayCanvas selects vertex color support when the instance is constructed.
    this.mesh.setPositions([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    this.mesh.setColors32(new Uint8Array(12));
    this.mesh.update();
    const instance = new MeshInstance(this.mesh, mat, this.root);
    instance.cull = false;
    this.root.enabled = false;
    this.root.addComponent("render", { meshInstances: [instance], castShadows: false });
    app.root.addChild(this.root);
    this.root.once("destroy", () => mat.destroy());
  }
  clear() {
    this.root.enabled = false;
    this.raining = false;
    this.volleys.length = this.particles.length = 0;
  }
  get active() {
    return this.raining || this.volleys.length > 0 || this.particles.length > 0;
  }
  private add(kind: Particle["kind"], p: Vec3, v: Vec3, r: number, color: number, life: number) {
    if (this.particles.length >= 180) this.particles.shift();
    this.particles.push({ kind, p: p.clone(), v, r, color, life, age: 0 });
  }
  shoot(shot: Shot, origin: Vec3 | undefined, camera: Entity, blood: boolean, reduced: boolean) {
    const rail = shot.weaponType === "railgun";
    const color = rail || shot.charged ? ice : warm;
    if (origin && shot.rays.length) {
      this.volleys.push({
        weapon: shot.weaponType,
        origin,
        age: 0,
        color,
        rail,
        ends: shot.rays.map((r) => new Vec3(r.x, r.y, r.z)),
      });
      if (!reduced) {
        const depth = origin.distance(camera.getPosition());
        if (!rail && !["revolver", "sawedoff"].includes(shot.weaponType)) {
          const port = new Vec3()
            .lerp(camera.getPosition(), origin, 0.62)
            .add(camera.right.clone().mulScalar(0.03));
          const velocity = camera.right.clone().mulScalar(0.84 + rand() * 0.15);
          velocity.y += 1.24;
          this.add("case", port, velocity, 0.004 * depth, 0xe3a233, 0.47);
        }
        for (let i = 0; i < 3; i++)
          this.add(
            "smoke",
            origin,
            new Vec3(rand() * 0.12, 0.24 + rand() * 0.08, rand() * 0.12).mulScalar(depth),
            0.024 * depth,
            0xcecdce,
            0.25 + i * 0.065,
          );
      }
      for (const ray of shot.rays)
        if (ray.surface)
          this.burst(
            new Vec3(ray.x, ray.y, ray.z),
            camera,
            false,
            reduced ? 2 : shot.rays.length > 1 ? 3 : 7,
            color,
          );
    }
    for (const hit of shot.impacts) {
      if (hit.boss && hit.lethal && !reduced) {
        for (let i = 0; i < 45; i++) {
          const origin = new Vec3(hit.x + rand() * 0.35, 1.1 + rand() * 0.65, hit.z + rand() * 0.35);
          const velocity = new Vec3(rand() * 3.6, 2 + rand() * 2.5, rand() * 3.6);
          this.add("spark", origin, velocity, 0.025, i % 2 ? warm : ice, 0.45 + Math.random() * 0.5);
          if (i % 5 === 0)
            this.add("smoke", origin, new Vec3(rand() * 0.4, 1.2, rand() * 0.4), 0.16, 0x736c67, 0.86);
        }
      }
      const wet = blood && !hit.metal;
      const count = hit.lethal ? 25 : hit.head ? 18 : 11;
      this.burst(
        new Vec3(hit.x, hit.y, hit.z),
        camera,
        wet,
        reduced ? 3 : shot.weaponType === "laser" ? 5 : count,
        color,
      );
    }
  }
  private burst(p: Vec3, camera: Entity, wet: boolean, count: number, color: number) {
    const normal = camera.getPosition().clone().sub(p);
    const distance = normal.length();
    normal.normalize();
    p.add(normal.clone().mulScalar(Math.min(distance * 0.35, wet ? 0.27 : 0.08)));
    for (let i = 0; i < count; i++) {
      const v = normal.clone().mulScalar(Math.random() * 1.55);
      v.x += rand() * (wet ? 3.2 : 2.25);
      v.y += rand() * 2.65 + 1.1;
      v.z += rand() * (wet ? 3.2 : 2.25);
      const scale = Math.min(1, distance * 0.63);
      this.add(
        wet ? "blood" : "spark",
        p,
        v.mulScalar(scale),
        scale * (wet ? 0.023 + Math.random() * 0.042 : 0.009),
        wet ? [0x600514, 0xe30919, 0x980514][i % 3] : i % 2 ? color : 0xfff4b5,
        wet ? 0.55 + Math.random() * 0.29 : 0.11 + Math.random() * 0.16,
      );
    }
  }
  private vertex(p: Vec3, color: number, alpha: number) {
    this.positions.push(p.x, p.y, p.z);
    this.colors.push(
      linear[color >> 16],
      linear[(color >> 8) & 255],
      linear[color & 255],
      Math.round(Math.max(0, Math.min(1, alpha)) * 255),
    );
  }
  private line(a: Vec3, b: Vec3, r: number, color: number, opacity: number) {
    const [l, h, u, v] = this.corners;
    const side = this.edge.cross(l.sub2(b, a), this.scratch.sub2(this.eye, a)).normalize().mulScalar(r);
    l.sub2(a, side);
    h.add2(a, side);
    u.add2(b, side);
    v.sub2(b, side);
    for (const p of [l, h, u, l, u, v]) this.vertex(p, color, opacity);
  }
  private disc(p: Vec3, r: number, color: number, alpha: number, ground = false, soft = false) {
    const x = ground ? Vec3.RIGHT : this.right,
      y = ground ? Vec3.FORWARD : this.up;
    const prev = this.corners[0].copy(p).addScaled(y, r);
    const next = this.corners[1];
    for (let i = 1; i <= 6; i++) {
      next
        .copy(p)
        .addScaled(x, Math.sin((i * Math.PI) / 3) * r)
        .addScaled(y, Math.cos((i * Math.PI) / 3) * r);
      this.vertex(p, color, alpha);
      this.vertex(prev, color, soft ? 0 : alpha);
      this.vertex(next, color, soft ? 0 : alpha);
      prev.copy(next);
    }
  }
  update(dt: number, camera: Entity, reduced: boolean, weapon: string, muzzle?: Vec3, rain = 0, clock = 0) {
    this.positions.length = this.colors.length = 0;
    this.eye.copy(camera.getPosition());
    this.up.copy(camera.up);
    this.right.copy(camera.right);
    // Wrap a fixed field around the eye. No new entities or simulation RNG.
    this.raining = rain > 0 && !reduced;
    if (this.raining) {
      const wrap = (v: number) => v - 18 * Math.floor(v / 18);
      const forward = camera.forward;
      for (let i = 1; i <= rain; i++) {
        const x = wrap(i * 7.324 - clock * 1.9 - this.eye.x + 9) - 9;
        const z = wrap(i * 11.927 - this.eye.z + 9) - 9;
        if (x * x + z * z < 2 || x * forward.x + z * forward.z < 0) continue;
        const y = wrap(6.827 * i - clock * 14 - this.eye.y + 6) - 6 + this.eye.y;
        if (y < 0.2) continue;
        this.dropStart.set(this.eye.x + x, y, this.eye.z + z);
        this.dropEnd.set(this.eye.x + x + 0.035, y + 0.25, this.eye.z + z);
        this.line(this.dropStart, this.dropEnd, 0.005, 0xb4ddff, 0.5);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const part = this.particles[i];
      const { kind, p, v, r, color } = part;
      const progress = part.age / part.life;
      if (progress >= 1) {
        this.particles.splice(i, 1);
        continue;
      }
      part.age += dt;
      if (kind === "stain") {
        this.disc(p, r * (1 + Math.min(1, progress * 6)), color, 0.75 * (1 - progress), true);
        continue;
      }
      if (kind !== "smoke") v.y -= dt * 10;
      p.addScaled(v, dt);
      if (p.y < 0.028) {
        if (kind === "blood") {
          p.y = 0.028;
          part.kind = "stain";
          part.age = 0;
          part.life = 2.4;
          part.color = 0x750721;
        } else this.particles.splice(i, 1);
        continue;
      }
      if (kind === "smoke") {
        this.disc(p, r * (1 + progress * 3), color, 0.29 * (1 - progress), false, true);
        continue;
      }
      if (kind === "case") {
        const axis = this.right
          .clone()
          .mulScalar(Math.cos(part.age * 39))
          .addScaled(this.up, Math.sin(part.age * 39))
          .mulScalar(r * 5);
        this.line(p, p.clone().add(axis), r, color, 1);
        continue;
      }
      const wet = kind === "blood";
      const size = r * (1 - progress * 0.65);
      this.line(p.clone().addScaled(v, wet ? -0.034 : -0.055), p, size * 0.66, color, 1 - progress);
      this.disc(p, size, color, 1 - progress * 0.73);
    }
    for (let i = this.volleys.length - 1; i >= 0; i--) {
      const shot = this.volleys[i];
      const { age, origin, ends, color, rail } = shot;
      if (muzzle && shot.weapon === weapon && i === this.volleys.length - 1 && age < 0.067)
        origin.copy(muzzle);
      const t = age / (rail ? 0.18 : 0.112);
      if (t >= 1) {
        this.volleys.splice(i, 1);
        continue;
      }
      shot.age += dt;
      const opacity = (1 - t) * (reduced ? 0.48 : 1);
      for (const end of ends) {
        const tail = new Vec3().lerp(origin, end, Math.max(0, (t - 0.48) * 1.9) ** 2);
        const head = new Vec3().lerp(origin, end, rail ? 1 : Math.min(1, 0.16 + t * 2.4));
        const width =
          (rail ? 0.009 : ends.length === 1 ? 0.0038 : 0.0023) *
          Math.min(1, origin.distance(this.eye) * 2) *
          (1 - t * 0.65);
        this.line(tail, head, width * 3, color, 0.21 * opacity);
        this.line(tail, head, width, color, opacity);
        this.line(tail, head, width * 0.38, 0xfffbe2, opacity);
        this.disc(head, width * 3.5, 0xffffcd, opacity);
      }
      if (!reduced && age < 0.067) {
        const size =
          origin.distance(this.eye) * (0.19 + Math.min(ends.length, 6) * 0.008) * (1 - age / 0.067);
        this.disc(origin, size * 1.55, color, 0.52, false, true);
        for (let j = 0; j < 7; j++) {
          const a = (j * 6.28) / 7 + age * 11;
          const tip = origin
            .clone()
            .addScaled(this.up, size * Math.cos(a) * 0.78)
            .addScaled(this.right, size * Math.sin(a) * 0.78);
          this.vertex(origin.clone().addScaled(this.right, size * 0.2), color, 0.9);
          this.vertex(origin.clone().addScaled(this.up, -size * 0.2), color, 0.95);
          this.vertex(tip, color, 0);
        }
        this.disc(origin, size * 0.56, color, 1, false, true);
        this.disc(origin, size * 0.32, 0xfffee4, 1);
      }
    }
    this.root.enabled = this.positions.length > 0;
    if (this.root.enabled) {
      this.mesh.setPositions(this.positions);
      this.mesh.setColors32(this.colors);
      this.mesh.update();
    }
  }
}
