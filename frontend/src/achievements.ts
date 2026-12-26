import type { Campaign } from "./Campaign";

export function achievements(c: Campaign) {
  const { graham: p, stats: s, kit } = c;
  const guns = Object.keys(c.mastery);
  const won = c.mode === "Campaign" && c.stage === "cleared";
  const endless = c.mode !== "Campaign";
  const arsenal = [...kit.weapons.keys()];
  const rows: [string, string, boolean][] = [
    ["Civil defense", "Secure all five optional defenses", c.jobsDone.size === 5],
    ["First blood", "Kill one infected", p.kills > 0],
    ["First purchase", "Carry a second weapon", arsenal.length > 1],
    ["Treasure hunter", "Find all five cases", c.secrets.size === 5],
    ["Archivist", "Collect three intel reports", c.intel.size >= 3],
    ["Rescuer", "Extract Meghan", won],
    ["Aftershock", "Extract in New Game+", won && c.plus],
    ["Night shift", "Extract on Nightmare", won && c.difficulty === "Nightmare"],
    ["Specialist", "30 kills with one weapon", Object.values(c.mastery).some((n) => n >= 30)],
    ["Arsenal", "Kill with four different weapons", guns.length >= 4],
    ["Sharpshooter", "Land five headshots", s.heads >= 5],
    ["Unstoppable", "Chain five kills within five seconds of each other", s.best >= 5],
    ["Last survivor", "Reach wave 6", endless && c.wave >= 6],
    ["Century", "Get 100 kills", p.kills >= 100],
    [
      "Field engineer",
      "Install both a barrel and loader on one weapon",
      [...kit.barrels].some((w) => kit.loaders.has(w)),
    ],
    ["Fully upgraded", "Buy all three damage tiers on one weapon", [...c.ranks.values()].includes(3)],
    ["Plate carrier", "Reach 50 armor", kit.armor >= 50],
    ["Relay rescue", "Defend the armor relay", c.relay >= 6],
    ["Finders keepers", "Find a hidden case", c.secrets.size > 0],
    ["Paid in full", "Bank 300 BP at once", c.bloodPoints >= 300],
    ["Window shopper", "Carry eight weapons", arsenal.length >= 8],
    ["Full arsenal", "Carry all 16 weapons", arsenal.length === 16],
    ["Flight school", "Acquire the flight suit", p.suited],
    ["Untouchable", "10 kills without taking health damage from run start", p.kills >= 10 && !s.damage],
    ["Head hunter", "Land 30 headshots", s.heads >= 30],
    ["Economist", "80% accuracy after at least 40 attacks", s.shots >= 40 && s.hits >= s.shots * 0.8],
    ["Blade runner", "10 blade kills", c.mastery.lightsaber >= 10],
    ["Hot hands", "15 laser kills", c.mastery.laser >= 15],
    ["Daily champion", "Reach wave 6 in Daily", c.mode === "Daily" && c.wave >= 6],
    ["Ten deep", "Reach wave 10", endless && c.wave >= 10],
    ["Graveyard shift", "Reach wave 25", endless && c.wave >= 25],
    ["Against all odds", "Reach wave 50", endless && c.wave >= 50],
    ["Last stand", "Extract with at most 10 HP", won && p.health <= 10],
    [
      "Pistol specialist",
      "Extract with 25+ kills, all pistol",
      won && guns.length === 1 && c.mastery.pistol >= 25,
    ],
    [
      "Speedrunner",
      "Extract from West Gate in under 4 minutes",
      won && c.guardiansDown === 5 && c.time < 240,
    ],
    ["Boss slayer", "Destroy five guardians", c.guardiansDown >= 5],
    [
      "Silent network",
      "Destroy the Siren",
      c.stage === "rescue" || c.stage === "extract" || won || (endless && c.wave >= 6),
    ],
  ];
  return rows;
}
