import { test } from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { voiceLines, dialogueClips } from "../src/scenes/voiceLines.ts";
import { openings, rescue, ending } from "../src/scenes/story.ts";
import { districts } from "../src/rules.ts";
import { jobs } from "../src/Campaign.ts";

test("every shot is recorded by its assigned cast member", () => {
  const cast = new Set();
  for (const film of [...openings, rescue, ending]) {
    for (const shot of film.shots) {
      const name = shot.speaker.replace("Dock crew", "Crew").split(" ")[0].toLowerCase();
      cast.add(name);
      assert.equal(voiceLines[shot.line].replace(/\d+$/, ""), name);
    }
  }
  assert.equal(cast.size, 8);
  for (const id of Object.values(voiceLines))
    assert.ok(statSync(new URL("../public/audio/voice/" + id + ".mp3", import.meta.url)).size > 5000);
});

test("dispatch resolves dynamic reports and ignores ordinary inventory notices", () => {
  for (const d of districts) assert.equal(dialogueClips("Sam Elstad: " + d.brief).length, 1);
  for (const job of jobs)
    assert.equal(dialogueClips("Sam: " + job.room + " secure. " + job.reward + ".").length, 1);
  assert.deepEqual(dialogueClips("Sam: Wave 217 is here. Watch the gates."), ["sam20"]);
  assert.deepEqual(
    dialogueClips(
      "Louis: Helix test suit. Hold jump to fly. The Blood Shop sells the palm beam. Meghan is marked.",
    ),
    ["louis4", "louis5"],
  );
  assert.deepEqual(dialogueClips("Already full · supplies left here"), []);
});
