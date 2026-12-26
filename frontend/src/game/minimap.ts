import { distancesFrom, cityCell, canPursue } from "../zombieRoutes";
import { worlds, shop } from "../../../shared/worlds";
import { sites } from "../rules";
import { CITY_MAP, streetKind } from "../../../shared/cityMap";
import { MEGHAN } from "../../../shared/campaign";

import { ALLIES, type Campaign } from "../Campaign";

const SCALE = 4;
const paths = worlds.map((w) => distancesFrom({ x: shop.x + 2.5, y: shop.y + 2.5 }, w.grid));
const width = CITY_MAP[0].length;

// Guide toward a walkable point along the route, even when the shop is behind a wall.
export function shopRoute(world: Campaign["world"], player: { x: number; y: number }) {
  const path = paths[worlds.indexOf(world)];
  return route(world, player, path);
}
let last: { world: Campaign["world"]; cell: number; path: Int16Array } | undefined;
export function missionRoute(c: Campaign) {
  const destination = c.destination;
  if (!destination) return;
  const cell = cityCell(destination);
  if (!last || last.world !== c.world || last.cell !== cell)
    last = { world: c.world, cell, path: distancesFrom(destination, c.world.grid) };
  return route(c.world, c.graham, last.path);
}
function route(world: Campaign["world"], player: { x: number; y: number }, path: Int16Array) {
  let cell = cityCell(player);
  const points = [];
  while (path[cell] > 0) {
    const next = [cell + 1, cell - 1, cell + width, cell - width].find((n) => path[n] === path[cell] - 1);
    if (next === undefined) break;
    cell = next;
    points.push({ x: (cell % width) + 0.5, y: Math.floor(cell / width) + 0.5 });
  }
  let target = points[0];
  for (const point of points.slice(0, 6)) {
    if (!canPursue(player, point, world.grid)) break;
    target = point;
  }
  return { points, target };
}

function streetColor(x: number, y: number) {
  const kind = streetKind(x, y);
  if (kind === "park") return "#829c6e";
  if (kind === "paving") return "#a9a49a";
  return "#666d71";
}

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private readonly base = document.createElement("canvas");
  constructor() {
    this.canvas = document.querySelector("#minimap")!;
    this.ctx = this.canvas.getContext("2d")!;
    this.canvas.width = CITY_MAP[0].length * SCALE;
    this.canvas.height = CITY_MAP.length * SCALE;
    this.base.width = this.canvas.width;
    this.base.height = this.canvas.height;
  }
  private current?: Campaign["world"];
  private redraw(world: Campaign["world"]) {
    this.current = world;
    const ctx = this.base.getContext("2d")!;
    ctx.fillStyle = "#192332";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    world.grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        ctx.fillStyle =
          row[x] === "0"
            ? world === worlds[0]
              ? streetColor(x + 0.5, y + 0.5)
              : world === worlds[1]
                ? "#956e50"
                : "#51667c"
            : "#394858";
        ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
      }
    });
    ctx.fillStyle = "#ea8954";
    for (const gate of world.gates) ctx.fillRect(gate.x * SCALE, gate.y * SCALE, SCALE, SCALE);
  }

  setVisible(visible: boolean) {
    this.canvas.hidden = !visible;
  }

  draw(campaign: Campaign) {
    const { ctx } = this;
    if (this.current !== campaign.world) this.redraw(campaign.world);
    ctx.drawImage(this.base, 0, 0);
    const player = campaign.graham;
    const { points, target } = shopRoute(campaign.world, player);
    const arrow = document.getElementById("shop-arrow")!;
    const distance = document.getElementById("shop-distance")!;
    const label = campaign.sheltered ? "Inside" : points.length + " m";
    if (distance.textContent !== label) distance.textContent = label;
    arrow.hidden = campaign.sheltered || !target;
    if (!campaign.sheltered && target) {
      arrow.style.transform =
        "rotate(" + (Math.atan2(target.y - player.y, target.x - player.x) - player.angle) + "rad)";
      ctx.beginPath();
      ctx.moveTo(player.x * SCALE, player.y * SCALE);
      for (const point of points) ctx.lineTo(point.x * SCALE, point.y * SCALE);
      ctx.strokeStyle = "#063d34";
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = "#73ffb5";
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    for (const v of campaign.world.rooms) {
      if (v === shop) {
        ctx.fillStyle = v.color;
        ctx.fillRect((v.x + 2.5) * SCALE - 11, (v.y + 2.5) * SCALE - 11, 22, 22);
        ctx.fillStyle = "#091520";
        ctx.font = "bold 21px monospace";
        ctx.fillText("$", (v.x + 2.5) * SCALE - 6, (v.y + 2.5) * SCALE + 7);
        continue;
      }
      if (Math.hypot(v.x + 2.5 - campaign.graham.x, v.y + 2.5 - campaign.graham.y) > 12) continue;
      const x = (v.x + 2.5) * SCALE,
        y = (v.y + 2) * SCALE;
      ctx.fillStyle =
        v.name === "SAFEHOUSE" || v.boxes.some((b) => !campaign.searched.has(b.id)) ? v.color : "#73818c";
      ctx.fillRect(x - 6, y - 6, 12, 12);
      ctx.fillStyle = "#091520";
      ctx.font = "bold 11px monospace";
      ctx.fillText(v.name === "SAFEHOUSE" ? "$" : v.name[0], x - 3, y + 4);
    }
    ctx.fillStyle = "#68d8db";
    for (const [id, ally] of Object.entries(campaign.allies)) {
      if (!campaign.activeAlly(id)) continue;
      ctx.beginPath();
      ctx.arc(ally.x * SCALE, ally.y * SCALE, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const guide = missionRoute(campaign);
    if (guide) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(player.x * SCALE, player.y * SCALE);
      for (const point of guide.points) ctx.lineTo(point.x * SCALE, point.y * SCALE);
      ctx.setLineDash([5, 3]);
      ctx.strokeStyle = "#ffd959";
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }
    if (campaign.job) {
      ctx.fillStyle = "#48dcff";
      ctx.font = "bold 16px monospace";
      ctx.fillText("D", campaign.job.x * SCALE - 4, campaign.job.y * SCALE + 5);
    }
    if (campaign.mission) {
      const { x, y } = campaign.mission;
      ctx.fillStyle = "#ffd959";
      ctx.fillRect(x * SCALE - 6, y * SCALE - 6, 12, 12);
      ctx.fillStyle = "#182230";
      ctx.font = "bold 12px monospace";
      ctx.fillText("!", x * SCALE - 3, y * SCALE + 4);
    }
    const boss = campaign.zombies.get(campaign.guardian.id);
    ctx.fillStyle = "#ff7a3a";
    for (const pool of campaign.pools) {
      ctx.strokeStyle = "#eeff56";
      ctx.beginPath();
      ctx.arc(pool.x * SCALE, pool.y * SCALE, 1.15 * SCALE, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const shot of campaign.projectiles) {
      ctx.beginPath();
      ctx.arc(shot.x * SCALE, shot.y * SCALE, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (campaign.stage === "extract") {
      ctx.fillStyle = "#bdf894";
      ctx.fillRect(ALLIES.aiden.x * SCALE - 3, ALLIES.aiden.y * SCALE - 3, 6, 6);
    } else if (campaign.meghanLocated && campaign.level === 5) {
      ctx.fillStyle = campaign.stage === "rescue" ? "#bdf894" : "#639a71";
      ctx.beginPath();
      ctx.arc(MEGHAN.x * SCALE, MEGHAN.y * SCALE, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffcd64";
    for (const [name, p] of Object.entries(sites))
      if (campaign.activeSite(name)) {
        ctx.font = "bold 14px monospace";
        ctx.fillText(name === "locker" ? "+" : "R", p.x * SCALE - 4, p.y * SCALE + 4);
      }
    for (const z of campaign.zombies.values()) {
      const elite = z === boss;
      ctx.beginPath();
      if (elite || z.kind === "plated") {
        const r = elite ? 6 : 3.5;
        ctx.rect(z.x * SCALE - r, z.y * SCALE - r, r * 2, r * 2);
      } else if (z.kind === "spitter" || z.kind === "howler") {
        ctx.moveTo(z.x * SCALE, z.y * SCALE - 5);
        ctx.lineTo(z.x * SCALE + 4, z.y * SCALE + 3);
        ctx.lineTo(z.x * SCALE - 4, z.y * SCALE + 3);
        ctx.closePath();
      } else ctx.arc(z.x * SCALE, z.y * SCALE, 3.3, 0, 2 * Math.PI);
      ctx.strokeStyle = elite ? "#ffe39b" : "#350716";
      ctx.lineWidth = 1.6;
      ctx.fillStyle = elite ? "#ff2377" : "#ff505a";
      ctx.fill();
      ctx.stroke();
    }
    const camera = campaign.graham;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(camera.x * SCALE, camera.y * SCALE, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(camera.x * SCALE, camera.y * SCALE);
    ctx.lineTo(camera.x * SCALE + 7 * Math.cos(camera.angle), camera.y * SCALE + 7 * Math.sin(camera.angle));
    ctx.stroke();
  }
}
