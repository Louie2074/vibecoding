import { venues } from "../../../shared/interiors";
import { sites } from "../rules";
import { CITY_MAP, ZOMBIE_GATES, streetKind } from "../../../shared/cityMap";
import { MEGHAN } from "../../../shared/campaign";
import { EPSTEIN } from "../../../shared/enemies";
import { weaponStats } from "../../../shared/weapons";
import { ALLIES, type Campaign } from "../Campaign";

const SCALE = 4;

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
    const ctx = this.base.getContext("2d")!;
    ctx.fillStyle = "#192332";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    CITY_MAP.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        ctx.fillStyle = row[x] === "0" ? streetColor(x + 0.5, y + 0.5) : "#394858";
        ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
      }
    });
    ctx.fillStyle = "#ea8954";
    for (const gate of ZOMBIE_GATES) ctx.fillRect(gate.x * SCALE, gate.y * SCALE, SCALE, SCALE);
  }

  setVisible(visible: boolean) {
    this.canvas.hidden = !visible;
  }

  draw(campaign: Campaign) {
    const { ctx } = this;
    ctx.drawImage(this.base, 0, 0);
    for (const v of venues) {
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
    for (const ally of Object.values(ALLIES)) {
      if (campaign.mode !== "Campaign" && (ally === ALLIES.louis || ally === ALLIES.aiden)) continue;
      ctx.beginPath();
      ctx.arc(ally.x * SCALE, ally.y * SCALE, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const pickup of campaign.weaponPickups.values()) {
      ctx.fillStyle = `#${weaponStats(pickup.weaponType).color.toString(16).padStart(6, "0")}`;
      ctx.fillRect(pickup.x * SCALE - 2, pickup.y * SCALE - 2, 4, 4);
    }
    const boss = campaign.zombies.get(EPSTEIN.id);
    if (boss) {
      ctx.fillStyle = "#fb688a";
      ctx.beginPath();
      ctx.arc(boss.x * SCALE, boss.y * SCALE, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ff7a3a";
    for (const shot of campaign.projectiles) {
      ctx.beginPath();
      ctx.arc(shot.x * SCALE, shot.y * SCALE, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (campaign.stage === "extract") {
      ctx.fillStyle = "#bdf894";
      ctx.fillRect(ALLIES.aiden.x * SCALE - 3, ALLIES.aiden.y * SCALE - 3, 6, 6);
    } else if (campaign.meghanLocated) {
      ctx.fillStyle = campaign.stage === "rescue" ? "#bdf894" : "#639a71";
      ctx.beginPath();
      ctx.arc(MEGHAN.x * SCALE, MEGHAN.y * SCALE, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffcd64";
    for (const [name, p] of Object.entries(sites))
      if (name === "locker" ? !campaign.locker : campaign.relay < 6) {
        ctx.font = "bold 14px monospace";
        ctx.fillText(name === "locker" ? "+" : "R", p.x * SCALE - 4, p.y * SCALE + 4);
      }
    ctx.fillStyle = "#ff5966";
    for (const z of campaign.zombies.values())
      if (
        campaign.relay >= 6 ||
        campaign.zombies.size === 1 ||
        Math.hypot(z.x - campaign.graham.x, z.y - campaign.graham.y) < 6
      )
        ctx.fillRect(z.x * SCALE - 2, z.y * SCALE - 2, 4, 4);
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
