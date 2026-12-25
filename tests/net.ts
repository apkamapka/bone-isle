/** The account, the character list and the save kept in the database. */
import { ok, section } from "./kit.ts";
import { createGame } from "../src/game.ts";
import * as IN from "../src/input.ts";
import * as AC from "../src/net/account.ts";
import * as CS from "../src/net/cloudSave.ts";
import * as SV from "../src/save.ts";
import * as BT from "../src/systems/battle.ts";
import * as CH from "../src/systems/character.ts";
import * as CHAT from "../src/systems/chat.ts";
import * as PS from "../src/systems/playerState.ts";
import * as SX from "../src/systems/sex.ts";

section("the login the game shares with the site, and the list of characters", () => {
  const now = Date.UTC(2026, 9, 2) / 1000;
  const s = AC.parseSession(
    JSON.stringify({ access_token: "a", refresh_token: "r", expires_at: now + 3600, user: { id: "u" } }),
  );
  ok(
    s?.accessToken === "a" && s.refreshToken === "r" && s.expiresAt === now + 3600,
    "the login supabase-js stores is read as it is",
  );
  ok(
    AC.parseSession(JSON.stringify({ currentSession: { access_token: "a", refresh_token: "r", expires_at: 1 } }))
      ?.accessToken === "a",
    "…and so is the older, wrapped shape",
  );
  ok(
    AC.parseSession(null) === null &&
      AC.parseSession("{") === null &&
      AC.parseSession("{}") === null &&
      AC.parseSession(JSON.stringify({ access_token: "", refresh_token: "r" })) === null,
    "nothing, garbage or half a login is no login at all",
  );
  ok(
    AC.isFresh(s, (now + 3600 - 120) * 1000) &&
      !AC.isFresh(s, (now + 3600 - 30) * 1000) &&
      !AC.isFresh(s, (now + 7200) * 1000),
    "a token with under a minute left is refreshed before it is used",
  );
  const rows = AC.cleanRows([
    { id: "1", name: "Ann", sex: "female", delete_at: null },
    { id: "2", name: "Bob", sex: "male", delete_at: "2026-10-09T12:00:00Z" },
    { id: "3", name: "Odd", sex: "other", delete_at: null },
    { id: 4, name: "Num", sex: "male" },
    null,
  ]);
  ok(
    rows.length === 2 &&
      rows[0].name === "Ann" &&
      rows[0].sex === "female" &&
      rows[1].deleteAt === "2026-10-09T12:00:00Z",
    "the list keeps what the database says and drops anything that is not a character",
  );
  ok(AC.cleanRows({ message: "JWT expired" }).length === 0, "an error body is no list");
  ok(
    AC.preselect(rows, "2") === 1 && AC.preselect(rows, "gone") === 0 && AC.preselect(rows, null) === 0,
    "the character entered last on this browser starts selected, else the first",
  );
  const t = Date.UTC(2026, 9, 2, 12);
  ok(
    AC.deletionNote(null, t) === null &&
      AC.deletionNote("2026-10-09T12:00:00Z", t) === "deleted in 7 days" &&
      AC.deletionNote("2026-10-03T06:00:00Z", t) === "deleted within a day" &&
      AC.deletionNote("2026-10-01T00:00:00Z", t) === "deleted within a day",
    "a character waiting for deletion says so in the list, and still plays until then",
  );
  ok(
    CH.characterName() === null && CH.characterId() === null && CHAT.SELF === "You",
    "where nobody logged in (dev, this suite) there is no character and the chat still says You",
  );
  CH.enterAs({ id: "1", name: "Ann", sex: "female" });
  ok(
    CH.characterName() === "Ann" && CH.characterId() === "1" && SX.playerSex() === "female",
    "entering as a character sets its name and its sex together",
  );
  CH.enterAs({ id: "2", name: "Bob", sex: "male" });
  ok(CH.characterName() === "Bob" && SX.playerSex() === "male", "…and entering as another replaces both");
});

section("Ctrl+L", () => {
  ok(PS.newPlayerState().lastBattleAt === -Infinity, "a character comes into the world out of battle");
  BT.markBattle(1000);
  ok(
    BT.inBattle(1000) && BT.inBattle(1059.9) && !BT.inBattle(1060.1) && Math.round(BT.battleLeft(1030)) === 30,
    "a fight blocks logging out until a minute after its last blow",
  );
  PS.active().lastBattleAt = -Infinity;
  ok(!BT.inBattle(1000), "…and with no fight there is no block");
  ok(
    BT.LOGOUT_REFUSED === "You may not logout during or immediately after a fight!",
    "the refusal is in Tibia's own words",
  );
  const key = (o) => IN.isLogoutKey({ key: "l", ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, ...o });
  ok(key({ ctrlKey: true }) && key({ ctrlKey: true, key: "L" }), "Ctrl+L logs out, Caps Lock or not");
  ok(
    !key({}) && !key({ ctrlKey: true, shiftKey: true }) && !key({ metaKey: true }),
    "…L alone is still Look, and nothing else logs out",
  );
  ok(
    !key({ ctrlKey: true, altKey: true, key: "ł" }),
    "AltGr+L types ł on a Polish keyboard and never logs anybody out",
  );
});

section("every character keeps its own save in the database", async () => {
  const LS = globalThis.localStorage;
  const rows = AC.cleanRows([
    { id: "1", name: "Ann", sex: "female", delete_at: null, worlds: { name: "Pandora" } },
    { id: "2", name: "Bob", sex: "male", delete_at: null, worlds: null },
    { id: "3", name: "Cid", sex: "male", delete_at: null },
  ]);
  ok(
    rows.length === 3 && rows[0].world === "Pandora" && rows[1].world === null && rows[2].world === null,
    "…and keeps it, or nothing when the database gave none",
  );
  const calls = [];
  let reply = () => ({ status: 200, json: "ok" });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const fn = url.includes("/rpc/") ? url.split("/rpc/")[1] : url.includes("/auth/v1/token") ? "token" : url;
    const body = typeof init?.body === "string" ? init.body : "";
    const args = body ? JSON.parse(body) : {};
    const h = init?.headers ?? {};
    calls.push({ fn, args, keepalive: init?.keepalive === true, auth: h.Authorization ?? "" });
    const r = reply(fn, args);
    return new Response(JSON.stringify(r.json), { status: r.status, headers: { "Content-Type": "application/json" } });
  };
  const notes = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => notes.get(k) ?? null,
    setItem: (k, v) => {
      notes.set(k, v);
    },
    removeItem: (k) => {
      notes.delete(k);
    },
  };
  let left = 0;
  const later = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  };
  const in1h = Math.floor(Date.now() / 1000) + 3600;
  const sess = { accessToken: "tok", refreshToken: "ref", expiresAt: in1h };
  LS.setItem(AC.AUTH_STORAGE_KEY, JSON.stringify({ access_token: "tok", refresh_token: "ref", expires_at: in1h }));
  const fresh = () => {
    CS.resetCloudSave();
    CS.setLeave(() => {
      left++;
    });
    calls.length = 0;
    left = 0;
  };
  const pend = (id) => {
    const t = LS.getItem(CS.PENDING_PREFIX + id);
    return t ? JSON.parse(t) : null;
  };
  fresh();
  const g = createGame();
  g.player.taskPoints = 4321;
  SV.deleteSave();
  SV.saveGame(g);
  const legacy = LS.getItem("bone-isle-save-v2");
  ok(
    !CS.online() && legacy !== null && SV.loadGame()?.player.taskPoints === 4321,
    "where nobody logged in (dev, this suite) the game saves to the browser's one slot, as before",
  );
  reply = (fn) =>
    fn === "enter_character"
      ? { status: 200, json: { status: "ok", session: "S1", save: null } }
      : { status: 200, json: "ok" };
  ok(
    (await CS.enterWorld(sess, "c1")) === "ok" && CS.online() && CS.enteredSave() === null,
    "a new character enters with no save",
  );
  ok(
    calls[0].fn === "enter_character" &&
      calls[0].args.p_id === "c1" &&
      !("p_resume_save" in calls[0].args) &&
      calls[0].auth === "Bearer tok",
    "…asking the database as the logged-in player",
  );
  ok(
    LS.getItem("bone-isle-save-v2") === null,
    "the shared save from before accounts is gone: every character starts from its own, a new one from level 1",
  );
  ok(SV.loadGame() === null, "…so the world starts a new game for it, on its own ship");
  SV.saveGame(g);
  ok(
    LS.getItem("bone-isle-save-v2") === null && pend("c1")?.s === "S1" && pend("c1")?.d.v === SV.SAVE_V,
    "a character's save never lands in the old slot: it is kept under the character until the database has it",
  );
  calls.length = 0;
  ok(
    (await CS.push()) === "saved" &&
      calls.length === 1 &&
      calls[0].fn === "save_character" &&
      calls[0].args.p_session === "S1" &&
      calls[0].args.p_save?.v === SV.SAVE_V,
    "a push sends the newest save with this window's session",
  );
  ok(pend("c1") === null, "…and once the database has it, the kept copy goes");
  calls.length = 0;
  ok((await CS.push()) === "saved" && calls.length === 0, "nothing new, nothing sent");
  g.player.taskPoints = 4322;
  SV.saveGame(g);
  CS.sendOnLeave();
  ok(
    calls.length === 1 && calls[0].keepalive && calls[0].args.p_save.player.taskPoints === 4322,
    "hiding or closing the tab sends the save in a request the browser finishes after the page is gone",
  );
  CS.sendOnLeave();
  ok(calls.length === 1, "…once, even when hiding and closing both fire");
  await later();
  ok(pend("c1") === null, "…and when it arrives, the kept copy goes");
  g.player.taskPoints = 4323;
  SV.saveGame(g);
  calls.length = 0;
  CS.sendOnLeave(Date.now() + 2 * 3600000);
  ok(
    calls.length === 0 && pend("c1")?.d !== undefined,
    "with the login run out it sends nothing; the kept copy goes with the next entry",
  );
  CS.record({ v: SV.SAVE_V, junk: "x".repeat(70000) });
  CS.sendOnLeave();
  ok(calls.length === 0, "a save too big for a closing tab waits for the next push instead");
  SV.saveGame(g);
  reply = () => ({ status: 503, json: { message: "down" } });
  ok(
    (await CS.push()) === "failed" && pend("c1")?.d !== undefined && left === 0,
    "the database down: the save stays kept, and the game goes on",
  );
  reply = (fn) =>
    fn === "token"
      ? { status: 400, json: { error: "invalid_grant" } }
      : { status: 401, json: { message: "JWT expired" } };
  ok(
    (await CS.push()) === "ended" && left === 1 && CS.takeNotice() === CS.NOTICE_LOGIN && pend("c1")?.s === "S1",
    "a login the server refuses even after a refresh: back to log in, with the save kept for the next entry",
  );
  ok(CS.takeNotice() === null, "a notice is shown once");
  fresh();
  reply = (fn) =>
    fn === "enter_character"
      ? { status: 200, json: { status: "ok", session: "S2", save: { v: 14, from: "db" } } }
      : { status: 200, json: "ok" };
  ok(
    (await CS.enterWorld(sess, "c1")) === "ok" &&
      calls[0].args.p_resume_session === "S1" &&
      calls[0].args.p_resume_save.player.taskPoints === 4323,
    "the next entry hands the kept save to the database, with the session it was made under",
  );
  ok(
    pend("c1") === null && CS.enteredSave() === JSON.stringify({ v: 14, from: "db" }),
    "…which decides; the game plays whatever the database hands back",
  );
  SV.saveGame(g);
  reply = () => ({ status: 200, json: "elsewhere" });
  calls.length = 0;
  ok(
    (await CS.push()) === "ended" && left === 1 && CS.takeNotice() === CS.NOTICE_ELSEWHERE,
    "entered from another window or device since: this one writes nothing and goes back to the list, saying why",
  );
  ok(pend("c1") === null, "…dropping its kept save, which is older than what the other one plays");
  calls.length = 0;
  SV.saveGame(g);
  CS.sendOnLeave();
  ok(
    (await CS.push()) === "ended" && calls.length === 0 && pend("c1") === null,
    "after that nothing more is sent or kept",
  );
  fresh();
  reply = (fn) =>
    fn === "enter_character"
      ? { status: 200, json: { status: "ok", session: "S3", save: null } }
      : { status: 200, json: "elsewhere" };
  await CS.enterWorld(sess, "c1");
  CS.checkIn();
  await later();
  ok(
    left === 1 &&
      calls[1]?.fn === "save_character" &&
      !("p_save" in calls[1].args) &&
      CS.takeNotice() === CS.NOTICE_ELSEWHERE,
    "a tab coming back into view asks, without writing, whether the character is still its own",
  );
  fresh();
  reply = (fn) =>
    fn === "enter_character"
      ? { status: 200, json: { status: "ok", session: "S4", save: null } }
      : { status: 200, json: "gone" };
  await CS.enterWorld(sess, "c1");
  SV.saveGame(g);
  ok(
    (await CS.push()) === "ended" && CS.takeNotice() === CS.NOTICE_GONE,
    "a character deleted meanwhile ends the visit too",
  );
  fresh();
  reply = (fn) =>
    fn === "enter_character"
      ? { status: 200, json: { status: "ok", session: "S5", save: null } }
      : { status: 200, json: "ok" };
  await CS.enterWorld(sess, "c1");
  SV.saveGame(g);
  calls.length = 0;
  await CS.autosaveTick();
  ok(
    calls.length === 1 && calls[0].fn === "save_character",
    "once a minute the newest save goes, if anything changed…",
  );
  calls.length = 0;
  await CS.autosaveTick();
  ok(calls.length === 0 && CS.PUSH_EVERY_MS === 60000, "…and nothing goes when nothing did");
  CS.startAutosave();
  CS.resetCloudSave();
  fresh();
  reply = () => ({ status: 200, json: { status: "gone" } });
  ok(
    (await CS.enterWorld(sess, "c9")) === "gone" && !CS.online(),
    "a character that is not this player's (or is deleted) cannot be entered",
  );
  reply = () => ({ status: 401, json: { message: "JWT expired" } });
  ok((await CS.enterWorld(sess, "c9")) === "login", "a refused login is told apart, so boot.ts can refresh it once");
  reply = () => ({ status: 500, json: {} });
  let threw = false;
  try {
    await CS.enterWorld(sess, "c9");
  } catch {
    threw = true;
  }
  ok(threw && !CS.online(), "a database that cannot be reached is an error, never an empty save");
  SV.saveGame(g);
  const real = JSON.parse(LS.getItem("bone-isle-save-v2"));
  SV.deleteSave();
  reply = () => ({ status: 200, json: { status: "ok", session: "S6", save: real } });
  await CS.enterWorld(sess, "c1");
  ok(SV.loadGame()?.player.taskPoints === 4323, "a character with a save plays that save");
  reply = () => ({ status: 200, json: { status: "ok", session: "S7", save: { v: 99 } } });
  await CS.enterWorld(sess, "c1");
  let err = "";
  try {
    SV.loadGame();
  } catch (e) {
    err = e.message;
  }
  ok(
    err === CS.SAVE_UNREADABLE,
    "one that cannot be read (corrupt, or from a newer build) stops the entry instead of starting over on top of it",
  );
  globalThis.fetch = realFetch;
  CS.resetCloudSave();
  LS.removeItem(AC.AUTH_STORAGE_KEY);
  SV.deleteSave();
});
