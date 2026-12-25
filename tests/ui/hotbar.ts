import { ok, section } from "../kit.ts";
import { createGame } from "../../src/game.ts";
import { saveGame, loadGame, deleteSave } from "../../src/save.ts";
import * as A from "../../src/systems/actions.ts";

section("adding and removing hotbar rows", () => {
  A.setActionSlotCount(A.ACTION_SLOTS_MIN);
  ok(A.actionSlotCount() === 6, "a bar starts at six, which is what every character had");
  ok(A.ACTION_SLOT_STEP === 6, "…and moves a ROW at a time, matching the phone deck's width");
  ok(A.actionSlots.length === A.ACTION_SLOTS_MAX, "the array is always full length, however much of it is in play");
  ok(A.addActionSlots() === true && A.actionSlotCount() === 12, "plus adds a row");
  ok(A.addActionSlots() && A.addActionSlots() && A.actionSlotCount() === 24, "…up to four rows");
  ok(
    A.addActionSlots() === false && A.actionSlotCount() === 24,
    "…and refuses past the ceiling, reporting it rather than silently doing nothing",
  );
  while (A.removeActionSlots()) {}
  ok(A.actionSlotCount() === 6, "minus walks back to six…");
  ok(
    A.removeActionSlots() === false,
    "…and stops there: a hotbar of zero is not a smaller hotbar, it is a missing one",
  );
  A.setActionSlotCount(12);
  A.setSlot(9, { type: "swap" });
  ok(A.slotAt(9)?.type === "swap", "a binding in the second row takes");
  A.removeActionSlots();
  ok(A.actionSlotCount() === 6, "…the row is dropped…");
  ok(A.slotAt(9) === null, "…and the binding under it stops firing, so a key cannot trigger a ghost");
  A.addActionSlots();
  ok(
    A.slotAt(9)?.type === "swap",
    "…but putting the row back brings the binding with it, because nothing was thrown away",
  );
  A.setSlot(9, null);
  A.setActionSlotCount(7);
  ok(A.actionSlotCount() === 6, "an off-row count from a save rounds to a whole row (7 → 6)");
  A.setActionSlotCount(1000);
  ok(A.actionSlotCount() === 24, "…and an absurd one is clamped, not trusted");
  A.setActionSlotCount(0);
  ok(A.actionSlotCount() === 6, "…as is a zero");
  A.setActionSlotCount(6);
});

section("the hotbar is saved", () => {
  deleteSave();
  const g = createGame();
  A.setActionSlotCount(18);
  A.setSlot(13, { type: "swap" });
  saveGame(g);
  A.setActionSlotCount(6);
  loadGame();
  ok(A.actionSlotCount() === 18, "a lengthened bar comes back lengthened");
  ok(A.slotAt(13)?.type === "swap", "…with the bindings that were only reachable at that length");
  deleteSave();
  A.setActionSlotCount(6);
});
