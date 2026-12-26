import { Color, Entity, Quat, StandardMaterial, Vec3 } from "playcanvas";
import { WEAPONS } from "../../../shared/weapons";
import { mechanism, type ArmId } from "./armory";

const GRIP = [0, -6, 0] as const;
type V = [number, number, number];
function finish(hex: number, glow = false) {
  const m = new StandardMaterial();
  m.diffuse = new Color((hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  m.gloss = 0.46;
  if (glow) {
    m.emissive = m.diffuse;
    m.emissiveIntensity = 1.6;
  }
  m.update();
  return m;
}
export function buildArm(id: ArmId) {
  const root = new Entity(id),
    body = new Entity("receiver"),
    feed = new Entity("feed"),
    bolt = new Entity("action");
  root.addChild(body);
  body.addChild(feed);
  body.addChild(bolt);
  const accent = finish(WEAPONS[id].color),
    light = finish(WEAPONS[id].color, true);
  const steel = finish(0x586677),
    black = finish(0x18212e),
    edge = finish(0x98a5ad),
    wood = finish(0x864733),
    brass = finish(0xe6ac50);
  function shape(
    parent: Entity,
    name: string,
    pos: V,
    size: V,
    mat: StandardMaterial,
    rot: V = [0, 0, 0],
    type: "box" | "cylinder" | "capsule" = "box",
  ) {
    const e = new Entity(name);
    e.addComponent("render", { type, material: mat, castShadows: false, receiveShadows: false });
    e.setLocalPosition(...pos);
    e.setLocalScale(...size);
    e.setLocalEulerAngles(...rot);
    parent.addChild(e);
    return e;
  }
  const box = (name: string, pos: V, size: V, m = black, parent = body, rot: V = [0, 0, 0]) =>
    shape(parent, name, pos, size, m, rot);
  const tube = (name: string, pos: V, d: number, length: number, m = steel, parent = body, rot: V = [90, 0, 0]) =>
    shape(parent, name, pos, [d, length, d], m, rot, "cylinder");
  const ribs = (z: number, n: number, width: number, y: number, parent = body) => {
    for (let i = 0; i < n; i++)
      box("rib", [0, y, z - i * 2], [width, 0.65, 0.96], i === 0 ? accent : black, parent);
  };
  function sights(z: number, y: number, w: number) {
    for (const x of [-1, 1]) {
      box("rear sight", [x * w, y, 1], [0.65, 1.8, 1.5]);
      box("dot", [x * w, y + 0.36, 1.81], [0.34, 0.34, 0.18], light);
    }
    box("front post", [0, y, z], [0.5, 2, 1], accent);
  }
  const short = id === "machinepistol" || id === "revolver";
  const classic = id === "revolver" || id === "sawedoff";
  box("grip", [0, -6, 0], [3.8, 11, 5], classic ? wood : black, body, [-14, 0, 0]);
  box("frame", [0, -1.8, -4], [short ? 4 : 6, 3, 14], classic ? wood : steel);
  const handle = (x: number, y: number, z: number) => {
    box("charging arm", [x, y, z], [6, 1, 1], steel, bolt);
    tube("knob", [x + Math.sign(x) * 3, y, z], 2.4, 2.7, black, bolt);
  };
  const mag = (x: number, y: number, z: number, width: number, height: number, depth: number) => {
    box("magazine", [x, y, z], [width, height, depth], black, feed);
    box("base plate", [x, y - height / 2, z], [width + 0.6, 1.4, depth + 0.5], accent, feed);
    for (const side of [-1, 1])
      box("inlay", [x + (side * width) / 2, y, z], [0.3, height * 0.76, depth * 0.45], steel, feed);
  };
  const drum = (x: number, y: number, z: number, d: number) => {
    tube("drum", [x, y, z], d, 7, black, feed);
    tube("rim", [x, y, z + 3.55], d - 0.8, 0.6, accent, feed);
    tube("cap", [x, y, z + 4], d - 2, 0.6, steel, feed);
    tube("hub", [x, y, z + 4.5], 3, 0.8, black, feed);
  };
  let contact: V = [0, -5, -13];
  switch (id) {
    case "revolver":
      tube("barrel", [0, 1, -16], 3.7, 16, edge);
      box("top strap", [0, 3, -10], [2.8, 1, 23], steel);
      tube("cylinder", [0, 0.3, -4], 7.1, 8, steel, feed);
      for (let i = 0; i < 6; i++) {
        const x = Math.cos((i * Math.PI) / 3) * 2.25,
          y = 0.3 + Math.sin((i * Math.PI) / 3) * 2.25;
        tube("chamber", [x, y, 0.06], 1.6, 0.4, black, feed);
        tube("cartridge", [x, y, 0.3], 1.15, 0.25, brass, feed);
      }
      box("hammer", [0, 2, 2], [1, 3, 2], black, bolt, [-24, 0, 0]);
      sights(-21, 4, 1);
      contact = [-2, -2, -3];
      break;
    case "machinepistol":
      box("slide", [0, 1, -6], [4.3, 4.5, 20], black, bolt);
      box("slide insert", [0, 3.3, -7], [2.6, 0.35, 12], accent, bolt);
      ribs(-1, 4, 4.6, 3.6, bolt);
      sights(-15, 4, 1.45);
      tube("ported brake", [0, 1, -18], 4, 5, steel);
      mag(0, -11, 0, 3.6, 11, 4);
      contact = [0, -10, 0];
      break;
    case "sawedoff":
      box("walnut stock", [0, -1, 3], [6.6, 6, 8], wood);
      box("breech", [0, 0, -2], [8, 3, 6], steel);
      for (const x of [-2.05, 2.05]) {
        tube("barrel", [x, 1, -12], 4, 24, black, bolt);
        tube("shell", [x, 1, 0.3], 3.3, 1, brass, bolt);
        tube("muzzle band", [x, 1, -23], 4.25, 1, edge, bolt);
        tube("fresh shell", [x, 0, 0], 3.1, 5, accent, feed);
        tube("rim", [x, 0, 2.6], 3.4, 0.65, brass, feed);
      }
      box("rib", [0, 2.6, -12], [1, 0.65, 23], steel, bolt);
      box("bead", [0, 3.2, -23], [0.7, 0.7, 0.7], light, bolt);
      contact = [0, -1, 2];
      break;
    case "carbine":
      box("upper", [0, 1, -8], [5, 6, 24], black);
      box("green guard", [0, 0.5, -25], [5.4, 5, 14], accent);
      tube("gas tube", [0, 0.8, -36], 2.7, 10);
      ribs(-12, 10, 5.6, 4);
      for (const x of [-2, 2]) box("optic frame", [x, 6, -5], [0.65, 5, 2], steel);
      box("optic hood", [0, 8.5, -5], [4.7, 0.6, 2], steel);
      box("dot", [0, 6, -5], [0.45, 0.45, 0.35], light);
      mag(0, -8, -10, 4.2, 13, 6);
      handle(-4, 1, -6);
      break;
    case "flechette":
      box("dart housing", [0, 0, -10], [8, 6, 24], edge);
      for (let i = -2; i <= 2; i++) {
        tube("flute", [i * 1.7, 0.4, -27], 1.65, 14, black);
        tube("dart", [i * 1.5, 3.5, -9], 1.35, 16, i % 2 ? steel : accent, feed);
        tube("dart tail", [i * 1.5, 3.5, -0.7], 1.1, 0.8, light, feed);
      }
      box("cassette", [0, 2.7, -9], [8, 0.85, 17], black, feed);
      box("lock", [0, 4.5, -14], [9, 1, 2], black, bolt);
      contact = [-3, 3, -9];
      break;
    case "marksman":
      box("stock", [0, -1, -9], [5.7, 5, 29], wood);
      tube("receiver", [0, 1, -12], 5, 30, steel);
      tube("long barrel", [0, 1, -40], 2.5, 26, black);
      tube("brake", [0, 1, -51], 3.6, 6);
      for (const z of [-5, -15]) box("scope mount", [0, 4, z], [3, 4, 2]);
      tube("scope", [0, 6, -11], 4.6, 19, black);
      for (const z of [-20, -2]) tube("scope bell", [0, 6, z], 6.2, 4, steel);
      tube("bezel", [0, 6, 0.1], 5.7, 0.6, accent);
      tube("glass", [0, 6, 0.46], 5, 0.22, finish(0x163a4b));
      box("glint", [-1, 7, 0.62], [1.4, 0.3, 0.1], edge);
      handle(4, 1, -3);
      mag(0, -5, -10, 4, 7, 7);
      break;
    case "hurricane":
      box("compact body", [0, 0, -6], [6, 7, 19], black);
      tube("suppressor", [0, 1, -21], 5, 13, steel);
      for (const z of [-16, -20, -24]) tube("collar", [0, 1, z], 5.5, 1, accent);
      drum(0, -6, -9, 14);
      sights(-14, 4, 2);
      handle(-4, 2, -9);
      contact = [-4, -7, -6];
      break;
    case "lmg":
      box("box receiver", [0, 0, -10], [9, 8, 25], finish(0x49533d));
      tube("heavy barrel", [0, 0, -34], 4, 26);
      box("feed cover", [0, 0, 11], [9.3, 1.5, 22], black, bolt);
      ribs(19, 8, 8, 1, bolt);
      mag(-6, -7, -8, 11, 11, 12);
      for (let i = 0; i < 7; i++) {
        tube("belt link", [-4 - i * 1.45, 2 - i * i * 0.12, -6], 1.35, 6, brass, feed);
        tube("link band", [-4 - i * 1.45, 2 - i * i * 0.12, -6], 1.5, 1.5, black, feed);
      }
      for (const x of [-3, 3]) box("handle", [x, 5, -21], [1, 6, 2]);
      box("handle bridge", [0, 8, -21], [7, 1.3, 2], accent);
      contact = [-8, -2, -8];
      break;
    case "railgun":
      box("power core", [0, 0, -8], [7, 7, 22], black);
      tube("capacitor", [0, 3, -8], 5, 18, accent, feed);
      tube("cell light", [0, 3, 1.2], 3.5, 0.6, light, feed);
      for (const side of [-1, 1]) {
        box("rail", [side * 4, 2, -23], [2, 5, 37], steel, bolt);
        box("conductor", [side * 3.4, 4.6, -23], [0.75, 0.4, 36], light, bolt);
        for (let i = 0; i < 6; i++) box("coil", [side * 4, 2, -13 - i * 5], [2.6, 6, 1.4], black, bolt);
      }
      contact = [0, 3, -2];
      break;
    case "shredder":
      box("red chassis", [0, 0, -9], [8, 7, 23], accent);
      for (const x of [-2, 2]) {
        tube("vented tube", [x, 1, -27], 3.8, 17, black, bolt);
        drum(x * 2, -6, -10, 9);
      }
      ribs(-2, 8, 8.6, 3.8);
      box("heat shield", [0, 1, -22], [9, 6, 5], steel, bolt);
      sights(-18, 5, 2.8);
      contact = [-3, -6, -8];
      break;
  }
  // Rear-facing plates, fasteners and sight details stay visible from the eye.
  if (id === "sawedoff") {
    box("butt cap", [0, -1, 7], [6.8, 6.1, 0.8], black);
    box("break lever", [0, 1.95, 3], [1.3, 0.6, 6], brass, body, [0, 12, 0]);
    for (const x of [-2, 2]) tube("hinge", [x, 1, 1.1], 1.7, 1, edge);
  } else if (id !== "revolver" && id !== "marksman") {
    const plate = id === "machinepistol" ? bolt : body;
    const rear =
      id === "machinepistol" || id === "carbine" || id === "hurricane"
        ? 4
        : id === "lmg"
          ? 2.5
          : id === "railgun"
            ? 3
            : id === "shredder"
              ? 2.5
              : 2;
    box("backplate", [0, 0, rear + 0.1], [4.2, 3, 0.4], steel, plate);
    box("catch", [0, 0, rear + 0.4], [2, 0.75, 0.5], black, plate);
    for (const x of [-1.45, 1.45]) tube("pin", [x, 0, rear + 0.45], 0.5, 0.5, edge, plate);
    for (let i = 0; i < 3; i++) box("indicator", [-1 + i, 1, rear + 0.35], [0.58, 0.25, 0.15], light, plate);
  }
  // Hands and sleeves stay in camera space. Only their anchor points follow the mechanisms.
  const glove = finish(0x392e2b),
    sleeve = finish(0x253248);
  function arm(side: number) {
    const palm = box("glove", [0, 0, 0], [5.4, 5.6, 6], glove, root);
    const cuff = box("cuff", [0, 0, 0], [6, 2.4, 5.9], sleeve, root);
    const thumb = box("thumb", [0, 0, 0], [1.5, 1.9, 4], glove, root);
    const fore = shape(root, "sleeve", [0, 0, 0], [6, 18, 6], sleeve, [0, 0, 0], "capsule");
    const axis = new Vec3(),
      q = new Quat(),
      point = new Vec3();
    return (p: readonly [number, number, number]) => {
      body.getLocalTransform().transformPoint(point.set(...p), point);
      point.x += side * 1.8;

      palm.setLocalPosition(point);
      axis.set(side * 20, -36, -17).sub(point);
      fore.setLocalPosition(point.x + axis.x / 2, point.y + axis.y / 2, point.z + axis.z / 2);
      fore.setLocalScale(6, axis.length() * 0.5, 6);
      fore.setLocalRotation(q.setFromDirections(Vec3.UP, axis.normalize()));
      cuff.setLocalRotation(q);
      cuff.setLocalPosition(point.x + axis.x * 3, point.y + axis.y * 3, point.z + axis.z * 3);
      thumb.setLocalPosition(point.x - side * 2.4, point.y + 2, point.z);
    };
  }
  const right = arm(1),
    left = arm(-1);
  const tips: Record<ArmId, V> = {
    revolver: [0, 1, -24],
    machinepistol: [0, 1, -20.5],
    sawedoff: [0, 1, -24],
    carbine: [0, 0.8, -41],
    flechette: [0, 0.4, -34],
    marksman: [0, 1, -54],
    hurricane: [0, 1, -27.5],
    lmg: [0, 0, -47],
    railgun: [0, 2, -41.5],
    shredder: [0, 1, -35.5],
  };
  const muzzle = new Entity("muzzle");
  const sliding = id === "railgun" || id === "shredder" || id === "sawedoff";
  (sliding ? bolt : body).addChild(muzzle);
  muzzle.setLocalPosition(...tips[id]);
  const anchor = new Vec3();
  return {
    root,
    muzzle,
    update(progress: number, kick: number, aspect: number, reduced: boolean) {
      const m = mechanism(id, progress, kick),
        { tilt, open, out, rack, turn, recoil } = m;
      const motion = reduced ? 0.28 : 1;
      body.setLocalPosition(
        14 * Math.min(1, aspect * 1.14) - tilt * 5 * motion,
        -15 + tilt * (id === "carbine" || id === "machinepistol" || id === "shredder" ? 7 : 2) * motion,
        -39 + recoil * 2 - tilt * 5,
      );
      body.setLocalEulerAngles(7 + (m.pitch - 7) * motion, m.yaw, m.roll * motion);
      bolt.setLocalPosition(0, 0, 2 * recoil + rack * 5);
      feed.setLocalPosition(0, -15 * out, 0);
      switch (id) {
        case "revolver":
          feed.setLocalPosition(-7 * open, 0, out * 3);
          feed.setLocalEulerAngles(0, 0, 360 * turn);
          bolt.setLocalEulerAngles(-45 * rack, 0, 0);
          break;
        case "machinepistol":
          feed.setLocalPosition(0, -13 * out, out * 4);
          break;
        case "sawedoff":
          bolt.setLocalPosition(0, 4.6 * open, -5 - 1.8 * open);
          bolt.setLocalEulerAngles(-36 * open, 0, 0);
          feed.enabled = open > 0.4 && turn < 1;
          feed.setLocalPosition(-6 * out, 5.8 * open + 3 * out, -6 + 10 * out);
          feed.setLocalEulerAngles(-36 * open, 0, 0);
          break;
        case "carbine":
          feed.setLocalPosition(-5 * out, -17 * out, -3 * out);
          feed.setLocalEulerAngles(-24 * out, 0, 0);
          break;
        case "flechette":
          feed.setLocalPosition(-11 * out, 7 * out, 0);
          bolt.setLocalPosition(0, 0, -6 * open + recoil);
          break;
        case "marksman":
          bolt.setLocalEulerAngles(0, 0, 55 * open);
          bolt.setLocalPosition(0, 0, 6 * open);
          feed.setLocalPosition(-5 * out, -11 * out, 0);
          break;
        case "hurricane":
          feed.setLocalPosition(-10 * out, -9 * out, 0);
          feed.setLocalEulerAngles(0, 0, -29 * out);
          break;
        case "lmg":
          bolt.setLocalPosition(0, 4, -20);
          bolt.setLocalEulerAngles(-48 * open, 0, 0);
          feed.setLocalPosition(-15 * out, -7 * out, 0);
          break;
        case "railgun":
          feed.setLocalPosition(0, 5 * out, 17 * out);
          bolt.setLocalPosition(0, 0, -6 * open + recoil);
          break;
        case "shredder":
          feed.setLocalPosition(0, -12 * out, 5 * out);
          feed.setLocalEulerAngles(0, 0, 26 * out);
          bolt.setLocalPosition(0, 0, 5 * rack + 4 * recoil);
          break;
      }
      right(GRIP);
      feed.getLocalTransform().transformPoint(anchor.set(...contact), anchor);
      const reach = Math.min(1, tilt * 2);
      left([
        -3 + (anchor.x + 3) * reach,
        -5 + (anchor.y + 5) * reach,
        (short ? -3 : -15) * (1 - reach) + anchor.z * reach,
      ]);
    },
  };
}
