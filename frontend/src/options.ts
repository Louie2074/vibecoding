import { armoryGuide } from "./armoryGuide";
import { achievements } from "./achievements";
import { Campaign } from "./Campaign";
import { limits, serviceRecord, career, profile, save, keys, defaults, validKey } from "./profile";
export const el = (id: string) => document.getElementById(id)!;
export function options(change: () => void) {
  const dialog = el("options") as HTMLDialogElement;
  armoryGuide(el("compare"));
  const render = () => {
    const list = el("fields");
    list.replaceChildren();
    const settings = profile.settings;
    const groups = {
      "Look & combat": "controls sensitivity zoomSpeed invert toggleAim toggleSprint autoReload autoAmmo",
      "Touch layout": "vertical touchSize fireSize opacity leftHand assist autoFire touchSprint edgeTurn",
      "Display & feedback": "quality fov reticle feedback subtitles cutscenes shake reduced blood highContrast",
      "Sound mixer": "master music effects weapons enemies environment interface radio dialogue",
      Keyboard: "",
    };
    const panels = Object.entries(groups).map(([title, fields]) => {
      const section = document.createElement("details");
      const heading = document.createElement("summary");
      heading.textContent = title;
      section.append(heading);
      list.append(section);
      return { section, keys: fields.split(" ") };
    });
    for (const [key, value] of Object.entries(settings)) {
      const label = document.createElement("label");
      label.textContent =
        (
          {
            vertical: "Touch vertical speed (%)",
            touchSize: "Move stick size",
            fireSize: "Fire button size",
            opacity: "Touch opacity",
            leftHand: "Left-handed touch",
            assist: "Touch aim assist",
            autoFire: "Touch auto fire",
            autoAmmo: "Auto loot ammo boxes",
            autoReload: "Automatic reload",
            feedback: "Damage numbers",
            reticle: "Crosshair size",
            shake: "Camera kick",
            radio: "Radio cues",
            dialogue: "Voice acting",
            environment: "Footsteps & landing",
            touchSprint: "Auto sprint on touch",
            edgeTurn: "Turn at fire stick edge",
            zoomSpeed: "Aim speed (%)",
            highContrast: "High contrast HUD",
            cutscenes: "Campaign cutscenes",
            reduced: "Reduced motion",
            blood: "Blood effects",
            invert: "Invert Y",
            toggleAim: "Toggle aim",
            toggleSprint: "Toggle sprint",
            fov: "Field of view",
          } as Record<string, string>
        )[key] ?? key;
      const input =
        typeof value === "string" ? document.createElement("select") : document.createElement("input");
      if (input instanceof HTMLSelectElement) {
        for (const item of key === "controls" ? ["Auto", "Mouse", "Touch"] : ["Low", "Medium", "High"])
          input.add(new Option(item, item, false, item === value));
      } else if (typeof value === "boolean") {
        input.type = "checkbox";
        input.checked = value;
      } else {
        input.type = "range";
        input.min = String(limits(key)[0]);
        input.max = String(limits(key)[1]);
        input.value = String(value);
      }
      const out = document.createElement("small");
      if (typeof value === "number") out.textContent = String(value);
      input.oninput = () => {
        const next =
          input instanceof HTMLInputElement && input.type === "checkbox"
            ? input.checked
            : typeof value === "number"
              ? Number(input.value)
              : input.value;
        if (typeof next === "number") out.textContent = String(next);
        Object.assign(settings, { [key]: next });
        change();
        save();
      };
      label.append(input, out);
      panels.find((panel) => panel.keys.includes(key))!.section.append(label);
    }
    for (const name of Object.keys(keys)) {
      const b = document.createElement("button");
      b.textContent = name + " · " + profile.bindings[name];
      b.onclick = () => {
        b.textContent = "Press a key";
        b.onkeydown = (e) => {
          if (e.code === "Tab" || e.code === "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          if (!validKey(e.code)) {
            b.textContent = "Use letter, arrow, shift or space";
            return;
          }
          const other = Object.keys(keys).find((k) => profile.bindings[k] === e.code);
          if (other) profile.bindings[other] = profile.bindings[name];
          profile.bindings[name] = e.code;
          change();
          save();
          render();
        };
      };
      b.onblur = () => {
        b.onkeydown = null;
        b.textContent = name + " · " + profile.bindings[name];
      };
      panels[panels.length - 1].section.append(b);
    }
    const rows = achievements(new Campaign("Campaign", "Standard", 0));
    el("award-title").textContent =
      "Achievements · " + rows.filter(([name]) => profile.badges.includes(name)).length + "/" + rows.length;
    el("awards").textContent = rows
      .map(([name, hint]) => (profile.badges.includes(name) ? "✓ " : "○ ") + name + " · " + hint)
      .join("\n");
    const t = profile.lifetime;
    const favorite = Object.entries(t)
      .filter(([k, v]) => k.endsWith(".kills") && !k.startsWith("all.") && v > 0)
      .sort(([, a], [, b]) => b - a)[0]?.[0]
      .split(".")[0];
    el("service").textContent =
      "Field XP · " +
      (t["all.field"] ?? 0) +
      " · Favorite · " +
      (favorite ?? "—") +
      " · Highest clear · " +
      ["—", "Story", "Standard", "Nightmare"][t["all.difficulty"] ?? 0] +
      "\n" +
      career() +
      " · " +
      (t["all.kills"] ?? 0) +
      " kills · " +
      (t["all.extractions"] ?? 0) +
      " extractions · Best full run " +
      (t["all.fastest"] ? t["all.fastest"] + "s" : "—") +
      " · Best wave " +
      (t["all.wave"] ?? 0) +
      "\nTitles at 10 / 30 / 100 kills · Last column shows accuracy\n" +
      serviceRecord();
    el("records").textContent =
      career() +
      " · 2 XP per kill, +3 per headshot, +50 per boss, +150 per extraction, 10 per weapon best kill, 100 per badge\nWeapon bests · " +
      (Object.entries(profile.mastery)
        .map(([w, n]) => w + " " + n)
        .join(" / ") || "None yet") +
      "\nLocal records · " +
      Object.entries(profile.records)
        .map(([name, score]) => name + " " + score)
        .join(" / ") +
      "\nBadges · " +
      profile.badges.join(" / ");
  };
  el("tutorial-reset").onclick = () => {
    profile.tutorial = false;
    save();
    el("tutorial-reset").textContent = "Hints enabled for the next fresh start";
  };
  el("fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      el("fullscreen").textContent = "Fullscreen unavailable";
    }
  };
  el("fullscreen").hidden = !document.fullscreenEnabled;
  el("restore").onclick = () => {
    Object.assign(profile.settings, defaults);
    Object.assign(profile.bindings, keys);
    save();
    change();
    render();
  };
  el("erase").onclick = () => {
    if (
      confirm("Clear career XP, lifetime totals, local scores, weapon bests, badges and tutorial progress?")
    ) {
      profile.lifetime = {};
      profile.mastery = {};
      profile.training = "";
      profile.records = {};
      profile.badges = [];
      profile.tutorial = false;
      save();
      render();
    }
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>(".options"))
    b.onclick = () => {
      render();
      dialog.showModal();
    };
}
