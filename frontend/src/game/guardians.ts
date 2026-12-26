import { Color, Entity, StandardMaterial } from "playcanvas";

type Action = {
  attack?: "salvo" | "ram" | "pulse" | "hook" | "lunge" | "stingers";
  at: number;
  duration: number;
  distance: number;
  swipe?: boolean;
};
type Part = "box" | "sphere" | "cylinder" | "cone";
const clamp = (x: number) => Math.min(1, Math.max(0, x));
// Local +Z is forward. All rigs use the same 2.05-unit skeleton as the hit test.
export function buildGuardian(kind: "dredger" | "mimic" | "brute" | "spitter" | "boss") {
  const warden = kind === "brute";
  const root = new Entity(
    kind === "boss" ? "siren" : warden ? "warden" : kind === "spitter" ? "bloom" : kind,
  );
  const paints = new Map<string, StandardMaterial>();
  root.once("destroy", () => {
    for (const m of paints.values()) m.destroy();
  });
  function joint(parent: Entity, x: number, y: number, z: number) {
    const e = new Entity("joint");
    parent.addChild(e);
    e.setLocalPosition(x, y, z);
    return e;
  }
  function mesh(
    parent: Entity,
    type: Part,
    paint: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    let mat = paints.get(paint);
    if (!mat) {
      mat = new StandardMaterial();
      const color = new Color().fromString("#" + paint.slice(-6));
      mat.diffuse = color;
      if (paint.startsWith("+")) mat.emissive = color;
      mat.update();
      paints.set(paint, mat);
    }
    const e = joint(parent, x, y, z);
    e.addComponent("render", { type, material: mat, castShadows: false });
    e.setLocalScale(w, h, d);
    e.setLocalEulerAngles(0, 0, angle);
    return e;
  }
  if (kind === "dredger" || kind === "mimic") {
    const heavy = kind === "dredger",
      body = joint(root, 0, 1, 0),
      metal = heavy ? "a34922" : "372a59",
      light = heavy ? "+ffa531" : "+ed6aff";
    mesh(body, heavy ? "cylinder" : "sphere", metal, 0, 0.05, 0, heavy ? 1 : 0.58, 1, 0.65);
    mesh(body, "sphere", "182235", 0, 0.67, 0.09, 0.59, 0.59, 0.56);
    if (heavy) mesh(body, "cylinder", metal, 0, 0.78, 0.09, 0.78, 0.1, 0.78);
    const arms = [-1, 1].map((s) => {
      mesh(body, "box", light, 0.12 * s, 0.67, 0.35, 0.16, 0.07, 0.08, s * 19);
      mesh(body, heavy ? "cylinder" : "cone", metal, 0.22 * s, -0.66, 0, heavy ? 0.34 : 0.16, 0.7, 0.34);
      const arm = joint(body, 0.43 * s, 0.39, 0);
      mesh(arm, "box", "253140", s * 0.13, -0.32, 0, heavy ? 0.35 : 0.15, 0.8, 0.26, s * 16);
      if (heavy) {
        mesh(arm, "box", metal, s * 0.24, -0.74, 0, 0.45, 0.45, 0.5);
        mesh(arm, "box", light, s * 0.24, -0.74, 0, 0.47, 0.08, 0.51);
      } else
        for (let i = 0; i < 3; i++)
          mesh(arm, "cone", light, s * (0.23 + i * 0.09), -0.91, 0, 0.07, 0.8, 0.08, 160 + s * i * 11);
      return arm;
    });
    const chain = mesh(body, "box", light, 0.4, 0.1, 0, 0.045, 0.045, 1);
    function pose(t: number, a: Action | undefined, rage: boolean) {
      const w = a ? clamp(1 - (a.at - t) / a.duration) : 0;
      body.setLocalPosition(0, 1 + Math.sin(t * (rage ? 10 : 5)) * (heavy ? 0.025 : 0.11) - w * 0.15, 0);
      body.setLocalEulerAngles((heavy ? -18 : 42) * w, 0, heavy ? 0 : Math.sin(t * 7) * 9);
      arms.forEach((arm, i) =>
        arm.setLocalEulerAngles(
          -w * (heavy ? 155 : 88) + Math.sin(t * 6 + i * 3) * 18,
          0,
          (i ? 1 : -1) * w * 24,
        ),
      );
      chain.enabled = heavy && !!a && a.distance > 3 && w > 0.74;
      if (chain.enabled && a) {
        const reach = (a.distance * (w - 0.74)) / 0.26;
        chain.setLocalScale(0.045, 0.045, reach);
        chain.setLocalPosition(0.4, 0.1 - reach * 0.15, reach / 2);
        chain.setLocalEulerAngles(17, 0, 0);
      }
    }
    return { root, pose };
  }
  if (kind === "boss") {
    // Suspended reactor with a rotating iris, folding shields and twin rail cannons.
    const unit = joint(root, 0, 1.12, 0),
      iris = joint(unit, 0, 0, 0.26);
    const steel = "506382",
      shell = "b9c5d9",
      dark = "101629",
      neon = "+56ecff",
      red = "+ff375c";
    mesh(unit, "sphere", dark, 0, 0, 0, 1.08, 1.1, 0.85);
    const lens = mesh(iris, "sphere", neon, 0, 0, 0.16, 0.4, 0.4, 0.26);
    const ring = Array.from({ length: 10 }, (_, i) => {
      const axis = joint(iris, 0, 0, 0);
      axis.setLocalEulerAngles(0, 0, i * 36);
      const blade = joint(axis, 0, 0.36, 0.11);
      mesh(blade, "box", i % 2 ? steel : shell, 0, 0, 0, 0.17, 0.24, 0.14, 18);
      mesh(blade, "box", neon, 0, -0.07, 0.08, 0.105, 0.028, 0.02);
      return blade;
    });
    const banks = [-1, 1].map((s) => {
      const arm = joint(unit, 0.42 * s, 0, 0);
      mesh(arm, "box", steel, s * 0.06, 0.03, 0, 0.24, 0.46, 0.28);
      const barrel = joint(arm, 0, -0.25, 0.04);
      mesh(barrel, "box", dark, 0, 0, 0, 0.24, 0.24, 0.82);
      for (const y of [-0.1, 0.1]) mesh(barrel, "box", shell, 0, y, 0.15, 0.22, 0.07, 0.65);
      mesh(barrel, "box", red, 0, 0, 0.414, 0.15, 0.095, 0.025);
      const fin = joint(arm, s * 0.13, 0.14, -0.14);
      mesh(fin, "box", steel, 0, 0.17, 0, 0.21, 0.88, 0.25);
      mesh(fin, "box", shell, 0, 0.36, 0.08, 0.165, 0.58, 0.18);
      mesh(fin, "box", red, 0, 0.36, 0.18, 0.042, 0.44, 0.028);
      const jet = mesh(arm, "cone", neon, 0, -0.55, -0.13, 0.14, 0.38, 0.14, 180);
      return { arm, barrel, fin, jet, s };
    });
    // The four captured guardians surround the original reactor.
    const pods = [-1, 1].map((s) => {
      const plate = joint(unit, s * 0.65, 0.12, 0.12);
      mesh(plate, "box", "ce5c19", 0, 0, 0, 0.45, 0.45, 0.52, -s * 15);
      for (const y of [-0.09, 0, 0.09])
        mesh(plate, "box", "+ffc050", 0, y, 0.27, 0.29, 0.032, 0.025, -s * 15);
      const hive = joint(plate, 0, 0.2, 0);
      for (const i of [-1, 0, 1]) {
        const pod = joint(hive, s * 0.1 * i, 0, 0);
        pod.setLocalEulerAngles(0, 0, -s * (25 + i * 26));
        mesh(pod, "sphere", "74275e", 0, 0.15, 0, 0.19, 0.39, 0.21);
        mesh(pod, "cone", "+baff36", 0, 0.39, 0, 0.13, 0.34, 0.13);
      }
      return { hive, plate };
    });
    const anchor = joint(unit, -0.76, -0.08, 0);
    mesh(anchor, "cylinder", steel, 0, -0.34, 0, 0.1, 0.68, 0.1);
    for (const side of [-1, 1]) {
      mesh(anchor, "box", shell, side * 0.13, -0.61, 0, 0.36, 0.09, 0.12, side * 28);
      mesh(anchor, "cone", neon, side * 0.25, -0.46, 0, 0.16, 0.25, 0.16);
    }
    const claw = joint(unit, 0.76, -0.08, 0);
    mesh(claw, "sphere", "422059", 0, -0.2, 0, 0.37, 0.44, 0.38);
    for (const i of [-1, 0, 1])
      mesh(claw, "cone", "+df74ff", i * 0.14, -0.48, 0.1, 0.12, 0.57, 0.12, 180 + i * 12);
    const crown = joint(unit, 0, 0.44, -0.08);
    for (const s of [-1, 0, 1])
      mesh(crown, "cone", red, s * 0.14, 0.18, 0, 0.13, s === 0 ? 0.53 : 0.37, 0.13, -s * 22);
    const pulse = joint(root, 0, 0.04, 0);
    for (let j = 0; j < 20; j++) {
      const ray = joint(pulse, 0, 0, 0);
      ray.setLocalEulerAngles(0, 18 * j, 0);
      mesh(ray, "box", red, 0, 0, 1, 0.28, 0.05, 0.024);
    }
    let previous: Action | undefined;
    function pose(t: number, a: Action | undefined, _enraged: boolean, phase = 1) {
      if (a) previous = a;
      const age = previous ? t - previous.at : 10;
      const move = previous?.attack;
      const wind = a ? clamp(1 + age / a.duration) : 0;
      const kick = age >= 0 ? clamp(1 - age / 0.45) : 0;
      const ram = move === "ram" || move === "lunge" ? wind + (!a ? kick : 0) : 0;
      const charging = move === "pulse" ? wind : 0;
      const spread = move === "salvo" || move === "stingers" ? wind : 0;
      anchor.setLocalEulerAngles(move === "hook" ? 38 * wind - 105 * kick : 9 * Math.sin(t * 4), 0, -10);
      claw.setLocalEulerAngles(move === "lunge" ? -95 * ram : -12, 0, 12);
      for (const { hive, plate } of pods) {
        hive.setLocalEulerAngles(12 * Math.sin(t * 3) + 72 * spread, 0, 0);
        plate.setLocalScale(1 + ram * 0.3, 1 + ram * 0.3, 1 + ram);
      }
      crown.enabled = phase >= 3;
      if (phase === 4) crown.setLocalEulerAngles(0, t * 210, 0);
      unit.setLocalPosition(
        0,
        1.12 + 0.05 * Math.sin(t * 4) + charging * 0.33 - ram * 0.22 - (move === "pulse" ? 0.41 * kick : 0),
        0,
      );
      unit.setLocalEulerAngles(22 * ram - 13 * charging, 0, Math.sin(t * 2) * 3);
      iris.setLocalEulerAngles(0, 0, t * 45 * phase + wind * 147);
      const size = 0.33 + wind * 0.25 + 0.04 * Math.sin(9 * t);
      lens.setLocalScale(size, size, 0.27);
      for (const blade of ring) blade.setLocalPosition(0, 0.34 + 0.095 * wind, 0.11 - 0.094 * kick);
      for (const { arm, barrel, fin, jet, s } of banks) {
        arm.setLocalPosition(s * (0.43 + 0.14 * spread - 0.19 * ram), 0.15 * spread, 0.23 * ram);
        barrel.setLocalPosition(0, -0.25, 0.04 + 0.25 * spread - 0.19 * kick);
        fin.setLocalEulerAngles(78 * ram, 0, -s * (12 + 14 * (phase - 1) + 39 * charging));
        jet.setLocalScale(0.14, 0.38 + 0.15 * Math.sin(t * 18 + s) + 0.39 * charging, 0.14);
      }
      pulse.enabled = move === "pulse" && (charging > 0 || kick > 0);
      if (pulse.enabled) {
        const r = age < 0 ? 1.2 - 0.87 * wind : 1 + 7 * clamp(age / 0.35);
        pulse.setLocalScale(r / root.getLocalScale().x, 1, r / root.getLocalScale().z);
      }
    }
    return { root, pose };
  }
  const black = "18202b",
    metal = "566477",
    rust = "bf501e",
    amber = "+ffae24",
    green = "+aeff37",
    vine = "194c48",
    purple = "592049";
  const body = joint(root, 0, 0.84, 0),
    head = joint(body, 0, 0.85, 0.1);
  const core = mesh(body, "sphere", warden ? amber : green, 0, 0.48, 0.235, 0.24, 0.28, 0.17);
  const petals: Entity[] = [];
  if (warden) {
    mesh(body, "box", black, 0, 0.24, 0, 0.59, 0.6, 0.41);
    mesh(body, "box", metal, 0, 0.53, 0, 0.85, 0.39, 0.48);
    mesh(body, "box", black, 0, 0.49, 0.25, 0.37, 0.36, 0.052);
    for (let i = -1; i <= 1; i++) mesh(body, "box", amber, 0, 0.48 + i * 0.086, 0.29, 0.27, 0.032, 0.04);
    mesh(head, "box", black, 0, 0, 0, 0.42, 0.43, 0.41);
    mesh(head, "box", rust, 0, 0.165, 0.015, 0.49, 0.15, 0.49);
    mesh(head, "box", amber, 0, 0.035, 0.215, 0.39, 0.052, 0.035);
    for (let i = -2; i <= 2; i++) mesh(head, "box", metal, i * 0.056, -0.105, 0.224, 0.03, 0.118, 0.06);
  } else {
    mesh(body, "sphere", vine, 0, 0.26, 0, 0.56, 0.89, 0.46);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        mesh(
          body,
          "sphere",
          "347460",
          side * (0.14 + j * 0.04),
          0.19 + 0.113 * j,
          0.165,
          0.088,
          0.32,
          0.1,
          -side * 49,
        );
      mesh(body, "sphere", purple, side * 0.23, -0.09, -0.08, 0.215, 0.62, 0.31, side * 24);
    }
    mesh(body, "sphere", purple, 0, 0.56, 0, 0.73, 0.46, 0.44);
    mesh(head, "sphere", purple, 0, 0, 0, 0.52, 0.52, 0.5);
    mesh(head, "sphere", "160f25", 0, 0, 0.17, 0.38, 0.39, 0.26);
    for (let i = 0; i < 10; i++) {
      const axis = joint(head, 0, 0, 0.07);
      axis.setLocalEulerAngles(0, 0, i * 36);
      const p = joint(axis, 0, 0.16, 0);
      petals.push(p);
      mesh(p, "sphere", i % 2 ? "bd326a" : "ed605d", 0, 0.204, 0, 0.226, 0.52, 0.12);
      mesh(p, "cone", green, 0, 0.195, 0.06, 0.055, 0.29, 0.056);
      mesh(axis, "cone", "ffdfac", 0, 0.113, 0.194, 0.062, 0.126, 0.08, 180);
    }
  }
  const limbs = [-1, 1].map((s) => {
    const hip = joint(root, s * 0.194, 0.825, 0),
      knee = joint(hip, 0, -0.375, 0);
    const arm = joint(body, s * 0.454, 0.588, 0),
      elbow = joint(arm, 0, -0.394, 0);
    const type = warden ? "box" : "sphere";
    mesh(hip, type, warden ? black : purple, 0, -0.17, 0, warden ? 0.29 : 0.18, 0.46, 0.29);
    mesh(knee, type, warden ? metal : vine, 0, -0.162, 0, warden ? 0.286 : 0.135, 0.4, 0.247);
    mesh(knee, type, warden ? black : purple, 0, -0.374, 0.065, warden ? 0.32 : 0.205, 0.152, 0.41);
    mesh(arm, type, warden ? metal : vine, 0, -0.174, 0, 0.185, 0.48, 0.219);
    mesh(elbow, type, warden ? black : purple, 0, -0.178, 0, warden ? 0.334 : 0.146, 0.476, 0.344);
    if (warden) {
      mesh(arm, "box", rust, 0, 0, 0, 0.394, 0.309, 0.52, s * -9);
      mesh(arm, "box", black, 0, -0.083, 0.276, 0.36, 0.073, 0.028, s * -9);
      mesh(elbow, "box", rust, 0, -0.172, 0.013, 0.373, 0.271, 0.36);
      for (let i = -1; i <= 1; i++)
        mesh(elbow, "box", black, i * 0.104, -0.172, 0.2, 0.053, 0.233, 0.02, -22);
      mesh(elbow, "box", metal, 0, -0.413, 0.052, 0.404, 0.201, 0.406);
      mesh(elbow, "box", amber, 0, -0.313, 0.208, 0.357, 0.031, 0.039);
      mesh(body, "cylinder", black, s * 0.324, 0.742, -0.204, 0.148, 0.475, 0.148);
      mesh(body, "cylinder", amber, s * 0.324, 0.974, -0.204, 0.15, 0.038, 0.15);
    } else {
      for (let i = 0; i < 3; i++)
        mesh(
          arm,
          "sphere",
          i === 1 ? "62b64a" : green,
          s * i * 0.067,
          0.07 - i * 0.093,
          0.024,
          0.23 - i * 0.034,
          0.25 - i * 0.03,
          0.23,
        );
      for (let i = -1; i <= 1; i++)
        mesh(elbow, "cone", "e9b39b", 0.085 * i, -0.46, 0.09, 0.076, 0.318, 0.083, 180 + i * 19);
      mesh(body, "cone", vine, s * 0.27, 0.8, -0.19, 0.2, 0.87, 0.21, -s * 31);
    }
    return { s, hip, knee, arm, elbow };
  });
  let last: Action | undefined;
  function pose(t: number, action: Action | undefined, enraged: boolean) {
    if (action) last = action;
    const age = last ? t - last.at : 10;
    const recovery = clamp(1 - age / (warden ? 0.55 : 0.38));
    const wind = action ? clamp(1 + age / action.duration) : 0;
    const release = action ? clamp(1 + age / 0.16) ** 2 : 0;
    const lift = Math.sin(wind * 1.57) ** 2 * (1 - release);
    const swipe = last?.swipe;
    const rush = warden && !swipe && (last?.distance ?? 0) > 2.25;
    const slam = warden && !rush && !swipe;
    const impact = age >= 0 ? recovery : release;
    const braced = age < 0 ? clamp(wind * 3) : recovery;
    const walk = Math.sin(t * 5) * (1 - braced);
    body.setLocalPosition(0, 0.84 + 0.026 * Math.cos(10 * t) - 0.085 * lift - 0.145 * impact, 0);
    body.setLocalEulerAngles(
      warden ? (rush ? 26 * braced : 60 * impact - 12 * lift) : 12 - 24 * lift + 32 * impact,
      swipe ? 30 * (lift - impact) : walk * 5,
      0,
    );
    head.setLocalEulerAngles(
      warden ? -10 * impact : -8 + 18 * lift,
      0,
      warden ? 0 : Math.sin(t * 2) * 6 + 22 * lift,
    );
    for (const { s, hip, knee, arm, elbow } of limbs) {
      hip.setLocalEulerAngles(
        s * walk * 22 + lift * s * 14 + (rush && age > 0 ? Math.sin(age * 24) * s * 29 * recovery : 0),
        0,
        s * 5,
      );
      knee.setLocalEulerAngles(16 * Math.max(0, s * walk) + lift * 12, 0, 0);
      const swing = swipe
        ? s > 0
          ? 135 * lift + 62 * impact
          : 0
        : slam
          ? 165 * lift + 16 * impact
          : rush
            ? (s > 0 ? 95 : 36) * braced
            : 36 * lift;
      arm.setLocalEulerAngles(-s * walk * 19 - swing, 0, s * (warden ? 10 : 23 + 44 * lift));
      elbow.setLocalEulerAngles(-18 - 30 * lift, 0, 0);
    }
    for (const [i, p] of petals.entries())
      p.setLocalEulerAngles(
        54 + 6 * Math.sin(t * 3 + i) - lift * 62 + impact * 24 - (enraged ? 13 : 0),
        0,
        0,
      );
    const pulse = 1 + 0.5 * lift + 0.1 * Math.sin(t * (enraged ? 14 : 5));
    core.setLocalScale(0.24 * pulse, 0.28 * pulse, 0.17 * pulse);
  }
  return { root, pose };
}
