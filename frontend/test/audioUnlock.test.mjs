import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldResumeAudio } from "../src/audioUnlock.ts";

test("mobile Chrome must resume suspended or interrupted weapon audio", () => {
  assert.equal(shouldResumeAudio("suspended"), true);
  assert.equal(shouldResumeAudio("interrupted"), true);
  assert.equal(shouldResumeAudio("running"), false);
  assert.equal(shouldResumeAudio("closed"), false);
});
