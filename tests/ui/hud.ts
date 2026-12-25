import { ok, section } from "../kit.ts";
import * as cfg from "../../src/config.ts";
import { HOME } from "../../src/content/maps.ts";
import { createGame } from "../../src/game.ts";
import * as IN from "../../src/input.ts";
import { deleteSave, loadGame, saveGame } from "../../src/save.ts";
import * as A from "../../src/systems/actions.ts";
import * as hl from "../../src/systems/hudLayout.ts";
import * as of from "../../src/systems/outfit.ts";
import * as pp from "../../src/systems/panelPrefs.ts";
import * as hud from "../../src/ui/hud.ts";

section("the movable HUD", () => {
  hl.resetHudLayout();
  hl.moveHudGroup("swap", 100, 200, 400, 800);
  const port = hl.placeHud("swap", 10, 10, 400, 800);
  ok(Math.abs(port.x - 100) < 1 && Math.abs(port.y - 200) < 1, "portrait move lands where dropped");
  const land = hl.placeHud("swap", 10, 10, 800, 400);
  ok(Math.abs(land.x - 0.78 * 800) < 1, "landscape keeps its own default");
  hl.moveHudGroup("slot0", 101, 203, 400, 800);
  hl.snapHudGroup("slot0", 40, 40, 400, 800, 8, 16, 6);
  const s0 = hl.placeHud("slot0", 40, 40, 400, 800);
  ok(s0.x % 8 < 0.5 || 8 - (s0.x % 8) < 0.5, "x snapped to the 8px grid");
  ok(s0.y % 8 < 0.5 || 8 - (s0.y % 8) < 0.5, "y snapped to the 8px grid");
  hl.moveHudGroup("slot1", 395, 5, 400, 800);
  hl.snapHudGroup("slot1", 40, 40, 400, 800, 8, 16, 6);
  const s1 = hl.placeHud("slot1", 40, 40, 400, 800);
  ok(Math.abs(s1.x - (400 - 40 - 6)) < 0.5, "right-edge magnet pulls flush to the margin");
  ok(Math.abs(s1.y - 6) < 0.5, "top-edge magnet pulls flush to the margin");
  hl.setHudUserScale(9);
  ok(hl.hudUserScale() === 1.6, "scale clamps at the max");
  hl.setHudUserScale(0.1);
  ok(hl.hudUserScale() === 0.7, "scale clamps at the min");
  hl.stepHudUserScale(1);
  ok(Math.abs(hl.hudUserScale() - 0.8) < 1e-9, "step raises by 10%");
  hl.applyHudPreset("compact");
  ok(!hl.hudMenuOpen(), "compact preset collapses the panel menu");
  const cp = hl.placeHud("slot0", 10, 10, 400, 800);
  const cl = hl.placeHud("slot0", 10, 10, 800, 400);
  ok(Math.abs(cp.x / 400 - cl.x / 800) > 0.001, "compact differs per orientation");
  hl.applyHudPreset("classic");
  ok(hl.hudMenuOpen(), "classic preset reopens the menu");
  localStorage.removeItem("bone-isle-hud-v2");
  const place = (o: "portrait" | "landscape") => (o === "portrait" ? hl.placeHud("swap", 10, 10, 400, 800) : hl.placeHud("swap", 10, 10, 800, 400));
  const kept = { portrait: { swap: { x: 0.25, y: 0.5 } }, landscape: { swap: { x: 0.5, y: 0.25 } } };
  localStorage.setItem("bone-isle-hud-v2", JSON.stringify({ locked: false, pos: kept }));
  hl.loadHudLayout();
  ok(Math.abs(place("portrait").x - 100) < 1 && Math.abs(place("landscape").x - 400) < 1, "a stored layout comes back, one per orientation");
  ok(hl.hudLocked(), "…but the lock boots on regardless of what was stored");
  hl.setHudUserScale(1.2);
  hl.toggleHudMenu();
  const menuBefore = hl.hudMenuOpen();
  hl.moveHudGroup("vitals", 40, 60, 400, 800);
  hl.saveHudLayout();
  const raw = localStorage.getItem("bone-isle-hud-v2");
  const data = JSON.parse(raw);
  ok(
    data.scale === 1.2 && data.menuOpen === menuBefore && Math.abs(data.pos.portrait.vitals.x - 0.1) < 1e-6,
    "scale + menu + per-orientation positions all persist",
  );
  hl.resetHudLayout();
  ok(hl.hudUserScale() === 1 && hl.hudMenuOpen(), "reset restores scale and menu");
});

section("zoom and collapse, window by window", () => {
  pp.resetPanelPrefs();
  ok(pp.panelZoom("equip") === 1 && !pp.panelCollapsed("equip"), "a fresh window is at 100% and open");
  pp.stepPanelZoom("equip", 1);
  pp.stepPanelZoom("equip", 1);
  ok(Math.abs(pp.panelZoom("equip") - 1.2) < 1e-9, "two + steps make 120%");
  ok(pp.panelZoom("skills") === 1, "zooming one window leaves the others alone");
  for (let i = 0; i < 30; i++) pp.stepPanelZoom("bag", -1);
  ok(pp.panelZoom("bag") === 0.5, "it stops at 50%");
  for (let i = 0; i < 30; i++) pp.stepPanelZoom("bag", 1);
  ok(pp.panelZoom("bag") === 1.5, "and at 150%");
  pp.togglePanelCollapsed("skills");
  ok(pp.panelCollapsed("skills") && !pp.panelCollapsed("equip"), "collapsing is per window too");
  pp.loadPanelPrefs();
  ok(Math.abs(pp.panelZoom("equip") - 1.2) < 1e-9 && pp.panelCollapsed("skills"), "both are remembered");
  pp.resetPanelPrefs();
  localStorage.setItem("bone-isle-panels-v1", "{oops");
  pp.loadPanelPrefs();
  ok(pp.panelZoom("equip") === 1, "corrupt settings fall back to the defaults");
  pp.resetPanelPrefs();
});

section("how much of the world fits on a screen", () => {
  ok(cfg.TILE === 32, "a tile is 32 px");
  ok(cfg.worldZoom(400, 400, false) === 2 && cfg.worldZoom(6000, 4000, false) === 3.2, "a desktop zooms 2 to 3.2 times");
  ok(cfg.worldZoom(390, 844, true) === 1 && cfg.worldZoom(768, 1024, true) === 1.5, "a phone may go down to 1");
  const f = cfg.worldZoom(1916, 931, false);
  ok(1916 / f / 32 > 21 && 1916 / f / 32 < 26, "a desktop shows about 23 tiles across");
});

section("the wardrobe's dyes", () => {
  ok(of.OUTFIT_COLORS.length === of.HUE_STEPS * of.SAT_ROWS && of.OUTFIT_COLORS.length === 133, "133 dyes, 19 by 7");
  ok(of.OUTFIT_COLORS.every((c) => /^#[0-9a-f]{6}$/.test(c)), "every dye is a colour");
  of.resetOutfit();
  of.setOutfitColor("primary", 12);
  of.setOutfitColor("secondary", 6);
  const kept = of.outfitSave();
  of.resetOutfit();
  of.loadOutfitSave(kept);
  ok(of.outfitState().primary === 12 && of.outfitState().secondary === 6, "the dyes survive a save");
  const plain = of.newPlayerOutfit?.() ?? null;
  of.loadOutfitSave({ ...kept, hair: 9999, primary: -3 });
  ok(of.OUTFIT_COLORS[of.outfitState().hair] && of.OUTFIT_COLORS[of.outfitState().primary], "a dye that is not on the rack falls back to one that is");
  void plain;
  of.resetOutfit();
});

section("the keyboard reaches every hotkey", () => {
  ok(
    IN.SPELL_KEY_ROW * 2 === A.ACTION_SLOTS_MAX,
    `two rows of F-keys is the whole bar (${IN.SPELL_KEY_ROW} x 2 = ${A.ACTION_SLOTS_MAX})`,
  );
  ok(IN.spellKeyLabel(0) === "F1" && IN.spellKeyLabel(11) === "F12", "the first twelve are plain F-keys");
  ok(
    IN.spellKeyLabel(12) === "\u21e7F1" && IN.spellKeyLabel(23) === "\u21e7F12",
    "…and the rest are the same twelve with shift",
  );
  const labels = new Set();
  for (let i = 0; i < A.ACTION_SLOTS_MAX; i++) labels.add(IN.spellKeyLabel(i));
  ok(labels.size === A.ACTION_SLOTS_MAX, "every slot has its own key, none shared");
  ok(!labels.has(""), "…and none is left without one");
});

section("the minimap uncovers as you walk", () => {
  deleteSave();
  const g = createGame();
  const ship = g.worlds[HOME];
  const tx = Math.floor(ship.w / 2);
  const ty = Math.floor(ship.h / 2);
  const R = hud.EXPLORE_RADIUS;
  const before = ship.explored.reduce((n, v) => n + v, 0);
  ok(before === 0, "a fresh world starts with nothing uncovered on the minimap");
  hud.revealMinimap(ship, tx, ty);
  ok(ship.explored[ty * ship.w + tx] === 1, "the tile stood on is revealed");
  ok(ship.explored[ty * ship.w + (tx - R)] === 1, "…and one radius away along an axis");
  ok(ship.explored[ty * ship.w + (tx - R - 1)] === 0, "…but one tile past the radius is not");
  ok(
    ship.explored[(ty - R) * ship.w + (tx - R)] === 0,
    "the reveal is a circle, not the square box it's computed over — a corner of that box stays fogged",
  );
  const afterFirst = ship.explored.reduce((n, v) => n + v, 0);
  hud.revealMinimap(ship, tx, ty);
  const afterSecond = ship.explored.reduce((n, v) => n + v, 0);
  ok(afterFirst > 0 && afterFirst === afterSecond, "revealing the same spot twice adds nothing");
  saveGame(g);
  const stored = JSON.parse(localStorage.getItem("bone-isle-save-v2"));
  ok(typeof stored.explored?.[HOME] === "string", "a walked world writes its mask");
  ok(!("cave" in (stored.explored ?? {})), "…and an untouched world writes no entry at all");
  const gb = loadGame();
  ok(!!gb, "the save with exploration on it still loads");
  const shipb = gb.worlds[HOME];
  ok(shipb.explored[ty * shipb.w + tx] === 1, "…the revealed tile is still revealed after a reload");
  ok(
    shipb.explored[(ty - R) * shipb.w + (tx - R)] === 0,
    "…while the untouched corner is still fogged, not accidentally revealed by the round trip",
  );
  deleteSave();
});
