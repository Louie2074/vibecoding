import { test } from "node:test";
import assert from "node:assert/strict";
import { worlds } from "../../shared/worlds.ts";
import { tileAt } from "../../shared/cityMap.ts";
import { readProfile } from "../src/profile.ts";
import { openings, rescue, ending, duration, frame } from "../src/scenes/story.ts";

const films = [...openings, rescue, ending];

test("every chapter has an opening and the rescue and escape take place on the final map", () => {
  assert.deepEqual(
    openings.map((film) => film.chapter),
    worlds.map((_, i) => i + 1),
  );
  assert.equal(rescue.chapter, worlds.length);
  assert.equal(ending.chapter, worlds.length);
  assert.equal(ending.shots.at(-1).van, "depart");
  assert.ok(rescue.shots.some((s) => s.cast?.some(([actor]) => actor === "meghan")));
});

test("each caption gets reading time and every film ends automatically", () => {
  for (const film of films) {
    let time = 0;
    for (const shot of film.shots) {
      assert.ok(shot.speaker && shot.line);
      const length = duration(shot);
      assert.ok(length >= shot.line.length / 17 && length >= 3);
      assert.equal(frame(film, time + 0.01, false).shot, shot);
      time += length;
      assert.equal(frame(film, time - 0.01, false).shot, shot);
    }
    assert.ok(time <= 18);
    assert.equal(frame(film, time + 0.01, false), undefined);
  }
});

test("camera paths stay clear of street walls and reduced motion holds each shot still", () => {
  for (const film of films) {
    const { grid } = worlds[film.chapter - 1];
    let time = 0;
    for (const shot of film.shots) {
      const length = duration(shot);
      const fixed = frame(film, time + 0.1, true);
      for (const [x, z] of shot.infected ?? []) assert.equal(tileAt(x, z, grid), "0");
      for (const [, x, z] of shot.cast ?? []) assert.equal(tileAt(x, z, grid), "0");
      for (let i = 0; i < 24; ++i) {
        const t = time + ((i + 0.5) / 24) * length;
        const still = frame(film, t, true);
        assert.deepEqual(still.position, fixed.position);
        assert.equal(still.drive, 0);
        assert.equal(still.fade, 0);
        for (const aspect of [16 / 9, 9 / 16]) {
          const pose = frame(film, t, false, aspect);
          const [x, y, z] = pose.position;
          assert.ok(y > 0 && pose.progress >= 0 && pose.progress < 1);
          if (y < 3.1) assert.equal(tileAt(x, z, grid), "0", film.title + " " + shot.line);
        }
      }
      time += length;
    }
  }
});

test("older profiles play the new scenes and saved preferences can disable them", () => {
  assert.equal(readProfile('{"version":2,"settings":{"reduced":true}}').settings.cutscenes, true);
  assert.equal(readProfile('{"version":2,"settings":{"cutscenes":false}}').settings.cutscenes, false);
});

test("the pulse turns the crowd together and the van pulls away only at the end", () => {
  const opening = openings[0];
  assert.equal(frame(opening, 0.5, false).turn, 0);
  assert.equal(frame(opening, 3, false).turn, 1);
  const depart = ending.shots.slice(0, -1).reduce((sum, s) => sum + duration(s), 0);
  assert.equal(frame(ending, depart - 0.01, false).drive, 0);
  assert.ok(frame(ending, depart + 2, false).drive > frame(ending, depart + 1, false).drive);
});
