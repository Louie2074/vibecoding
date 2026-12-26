import { eyeHeight } from "../../shared/movement.ts";
import { monsterSize } from "../src/rules.ts";
import { encode, decode } from "../src/checkpoints.ts";
import { Campaign, ALLIES } from "../src/Campaign.ts";
import { MEGHAN } from "../../shared/campaign.ts";
import { hasLineOfSight } from "../../shared/cityMap.ts";
import { chaseWaypoint, cityCell, distancesFrom } from "../src/zombieRoutes.ts";
import { WEAPONS } from "../../shared/weapons.ts";
import { unlockTier } from "../src/rules.ts";
import { sites } from "../src/rules.ts";
export function play(mode, difficulty, seed, route = "pistol", limit = 300, reload = false, precision = false) {
  let c = new Campaign(mode, difficulty, seed),
    p = c.graham;
  const goals = route === "detour" ? [ALLIES.ben, sites.locker, sites.relay] : [];
  const prepared = route === "prepared";
  let visited = 1;
  let shopped = false;
  let spent = 0,
    bossFrames = 0,
    quiet = 0,
    longest = 0,
    combat = false,
    encounters = 0,
    rounds = 0;
  let map,
    goal,
    peak = 0;
  const weapons = new Set();
  for (let frame = 0; frame < 60 * limit && !c.finished; frame++) {
    if (reload && (frame % 120 === 0 || c.offers.length)) {
      c = decode(encode(c));
      if (!c) throw Error("Save failed at frame " + frame);
      p = c.graham;
    }
    if (c.offers.length) c.choose(c.offers.includes("armor") ? "armor" : c.offers[0]);
    if (prepared && visited < c.wave) {
      visited = c.wave;
      goals.push({ x: 12.5, y: 29.5, shop: true }, { x: 8.5, y: 29.5 });
    }
    if (
      !shopped &&
      route !== "pistol" &&
      WEAPONS[route] &&
      c.tier >= (unlockTier[route] ?? 1) &&
      c.bloodPoints >= WEAPONS[route].cost
    ) {
      shopped = true;
      goals.push({ x: 12.5, y: 29.5, shop: true }, { x: 8.5, y: 29.5 });
    }
    const target =
      (goals[0] === sites.relay && c.level === 1 ? null : goals[0]) ??
      c.mission ??
      (c.stage === "rescue" ? MEGHAN : c.stage === "extract" ? ALLIES.aiden : null);
    let forward = 0;
    if (target) {
      if (target !== goal) {
        goal = target;
        map = distancesFrom(target, c.world.grid);
      }
      if (
        Math.hypot(p.x - target.x, p.y - target.y) < (target.shop ? 0.25 : 0.95) &&
        hasLineOfSight(p, target, c.world.grid)
      ) {
        if (target !== c.mission || c.level !== 2) c.interaction?.perform();
        if (c.shopping) {
          const budget = c.bloodPoints;
          if (prepared) {
            if (p.weaponType !== "rifle") c.buy("rifle");
            for (const item of ["upgrade", "trauma", "plates", "upgrade", "trauma", "plates", "upgrade"])
              c.buy(item);
          } else c.buy(route);
          spent += budget - c.bloodPoints;
          c.shopping = false;
        }

        if (!c.defending) goals.shift();
      } else {
        const next =
          hasLineOfSight(p, target, c.world.grid) || cityCell(p) === cityCell(target)
            ? target
            : chaseWaypoint(p, target, map);
        p.angle = Math.atan2(next.y - p.y, next.x - p.x);
        forward = 0.7;
      }
    }
    if (prepared && c.threat?.counter) c.shove();
    c.advance({ forward, strafe: 0, turn: 0, jump: prepared && c.threat?.progress > 0.72 });
    c.events.length = 0;
    if (c.stage === "boss") bossFrames++;
    if (c.zombies.size) {
      if (!combat) encounters++;
      quiet = 0;
    } else longest = Math.max(longest, ++quiet);
    combat = !!c.zombies.size;
    peak = Math.max(peak, c.zombies.size);
    if (frame % 5 === 0) {
      const dist = (z) => Math.hypot(p.x - z.x, p.y - z.y);
      const z = [...c.zombies.values()]
        .filter((z) => hasLineOfSight(p, z, c.world.grid))
        .sort((a, b) => dist(a) - dist(b))[0];
      if (z && dist(z) < WEAPONS[p.weaponType].range - 0.1) {
        p.angle = Math.atan2(z.y - p.y, z.x - p.x);
        p.pitch = precision ? Math.atan2(1.85 * monsterSize(z.kind ?? "walker", z.elite).height - eyeHeight(p), dist(z)) : 0;
        const shot = c.fire();
        if (shot) {
          weapons.add(shot.weaponType);
          if (Number.isFinite(WEAPONS[shot.weaponType].mag)) rounds++;
        }
      }
    }
    if (mode !== "Campaign" && c.wave >= 7) break;
  }
  return {
    stage: c.stage,
    wave: c.wave,
    seconds: c.time,
    hp: p.health,
    damage: c.stats.damage,
    points: p.points,
    kills: p.kills,
    peak,
    side: c.stats.side,
    weapons: [...weapons],
    rounds,
    spent,
    earned: spent + c.bloodPoints,
    bossSeconds: +(bossFrames / 60).toFixed(1),
    encounters,
    longestEmpty: +(longest / 60).toFixed(1),
    accuracy: c.accuracy,
  };
}
if (process.argv[1]?.endsWith("routes.mjs")) {
  for (const route of ["pistol", "shotgun", "rifle", "detour", "smg", "laser", "lightsaber", "prepared"])
    console.log(route, play("Campaign", "Standard", 42, route));
  for (const mode of ["Survival", "Daily"]) console.log(mode, play(mode, "Standard", 42, "pistol", 600));
}
