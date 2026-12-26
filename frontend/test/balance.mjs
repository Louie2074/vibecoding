// Keep normal movement, map collision and the live economy in every route.
import { play } from "./routes.mjs";
const batch = (mode, difficulty, route, precision = false) => {
  const samples = Array.from({ length: 12 }, (_, i) =>
    play(mode, difficulty, i + 1, route, 300, route === "prepared", precision),
  );
  const avg = (field) => +(samples.reduce((sum, x) => sum + x[field], 0) / samples.length).toFixed(1);
  return [
    mode,
    difficulty,
    route + (precision ? " (weak points)" : ""),
    samples.filter((s) => (mode === "Campaign" ? s.stage === "cleared" : s.wave >= 7)).length,
    ...[
      "seconds",
      "damage",
      "rounds",
      "spent",
      "earned",
      "bossSeconds",
      "encounters",
      "longestEmpty",
      "accuracy",
    ].map(avg),
  ].join(" | ");
};
console.log(
  "Mode | Difficulty | Route | Success / 12 | Time | Damage | Rounds | BP spent | BP credited | Boss time | Groups | Longest empty | Accuracy",
);
console.log("---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:");
for (const difficulty of ["Story", "Standard", "Nightmare"]) {
  for (const mode of ["Campaign", "Survival", "Daily"]) console.log(batch(mode, difficulty, "pistol"));
  if (difficulty === "Standard")
    for (const route of ["shotgun", "rifle", "smg", "laser", "lightsaber", "detour"])
      console.log(batch("Campaign", difficulty, route));
}
console.log(batch("Campaign", "Nightmare", "prepared"));
for (const route of ["pistol", "rifle", "shotgun"])
  console.log(batch("Campaign", "Standard", route, true));
console.log(batch("Campaign", "Nightmare", "prepared", true));
