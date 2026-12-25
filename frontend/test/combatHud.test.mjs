import assert from "node:assert/strict";
import { test } from "node:test";
import { combatHudLayout } from "../src/scenes/CombatHud.ts";

test("desktop combat HUD keeps health and weapons along the bottom edge", () => {
  const layout = combatHudLayout(960, 540, false);
  assert.equal(layout.healthPanel.y, 454);
  assert.equal(layout.weaponPanel.y, 454);
  assert.ok(layout.healthPanel.y + layout.healthPanel.h > 500);
});

test("touch combat HUD lifts health and weapons above the landscape stick zone", () => {
  const layout = combatHudLayout(960, 540, true);
  assert.ok(layout.healthPanel.y < 160);
  assert.ok(layout.weaponPanel.y < 160);
  assert.ok(layout.healthPanel.y + layout.healthPanel.h < 220);
  assert.ok(layout.weaponPanel.x + layout.weaponPanel.w < 800);
  assert.ok(layout.dispatch.y > layout.healthPanel.y + layout.healthPanel.h);
});

test("compact landscape touch HUD keeps the mission panel above health and weapons", () => {
  const layout = combatHudLayout(844, 390, true);
  assert.ok(layout.healthPanel.y >= layout.mission.y + layout.mission.h);
  assert.ok(layout.weaponPanel.y >= layout.mission.y + layout.mission.h);
  assert.ok(layout.healthPanel.x + layout.healthPanel.w <= layout.weaponPanel.x);
});

test("phone-width touch HUD keeps health, weapon, and minimap on screen", () => {
  const layout = combatHudLayout(390, 534, true);
  assert.ok(layout.healthPanel.x >= 0);
  assert.ok(layout.weaponPanel.x + layout.weaponPanel.w <= 390);
  assert.ok(layout.healthPanel.x + layout.healthPanel.w <= layout.weaponPanel.x);
  assert.ok(layout.minimap.x + layout.minimap.w <= 390);
  assert.ok(layout.mission.x + layout.mission.w <= layout.minimap.x);
  assert.ok(layout.healthPanel.y >= layout.minimap.y + layout.minimap.h);
});

test("combat HUD layout scales with a sharper 1920 by 1080 view", () => {
  const layout = combatHudLayout(1920, 1080, false);
  assert.equal(layout.healthPanel.y, 908);
  assert.equal(layout.weaponPanel.x, 1492);
  assert.equal(layout.healthPanel.w, 380);
});
