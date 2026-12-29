import { ok, section } from "../kit.ts";
import * as chat from "../../src/systems/chat.ts";
import { SOCKETS_MAX } from "../../src/content/companions.ts";
import { PIECE_KEYS } from "../../src/content/sea.ts";
import { createGame } from "../../src/game.ts";
import { setSail } from "../../src/intents/sea.ts";
import { companion } from "../../src/systems/companion.ts";
import { ELEMENTS } from "../../src/systems/elements.ts";
import { sea } from "../../src/systems/sea.ts";
import { skyOver } from "../../src/systems/sky.ts";
import { isAttuned } from "../../src/systems/tower.ts";
import { testCommand } from "../../src/testCommands.ts";

section("chat", () => {
  chat.resetChat();
  ok(chat.CHANNELS.length === 3, "three channels: one to talk in, two the game writes");
  ok(
    chat.CHANNELS.filter((c) => c.writable).length === 1,
    "…exactly one is writable, so there is nothing to choose between",
  );
  ok(
    chat.CHANNELS.every((c) => c.live),
    "…and none of them is a dead option",
  );
  ok(
    chat.CHANNELS.every((c) => c.delayS === undefined),
    "no client-side throttle: it is friction here and unenforceable once a server exists",
  );
  ok(chat.channel("loot").writable === false, "Loot is a log, not a channel");
  const r1 = chat.say("local", "hello", chat.SELF, 1);
  ok(r1.ok, "a live writable channel accepts a message");
  ok(chat.linesIn("local").length === 1, "…and it lands in that channel");
  ok(!!chat.bubbleFor(1), "…and over the speaker's head, addressed by entity id");
  ok(chat.say("local", "siema", chat.SELF, 1).ok, "a second message straight after the first is NOT refused");
  ok(chat.say("local", "and a third", chat.SELF, 1).ok, "…nor a third");
  const r4 = chat.say("loot", "x", chat.SELF, 1);
  ok(!r4.ok && r4.reason === "read-only", "a log still refuses to be typed into");
  ok(!chat.say("local", "   ", chat.SELF, 1).ok, "whitespace is not a message");
  ok(
    chat.bubbles().filter((b) => b.entity === 1).length === 1,
    "a second bubble replaces the first rather than stacking",
  );
  ok(chat.BUBBLE_S === 5, "speech hangs for five seconds — long enough to read twice, short of litter");
  chat.tickChat(4);
  ok(!!chat.bubbleFor(1), "…so it is still there after four");
  chat.tickChat(1.5);
  ok(!chat.bubbleFor(1), "…and gone after five");
  chat.resetChat();
  chat.say("local", "still here?", chat.SELF, 7);
  chat.tickChat(chat.BUBBLE_S * 12);
  ok(!chat.bubbleFor(7), "a bubble left alone for a minute of ticks is long gone");
  chat.resetChat();
  chat.setActiveChannel("local");
  chat.logLoot("a bone");
  chat.logServer("you advanced");
  ok(chat.unread() === 0, "the game's own log lines raise no badge — a badge that is always lit says nothing");
  chat.say("local", "hi", chat.SELF, 1);
  ok(chat.unread() === 0, "…and neither do your own words");
  chat.push("local", "oi", "Someone");
  chat.setActiveChannel("loot");
  chat.push("local", "oi again", "Someone");
  ok(chat.unread("local") === 1, "somebody else speaking in a channel you are not on does");
  chat.markAllRead();
  ok(chat.unread() === 0, "opening chat clears the count");
  chat.resetChat();
  for (let i = 0; i < chat.CHAT_HISTORY + 50; i++) chat.logServer(`line ${i}`);
  ok(chat.chatLines().length === chat.CHAT_HISTORY, "the log is capped");
  ok(
    chat.chatLines()[chat.CHAT_HISTORY - 1].text === `line ${chat.CHAT_HISTORY + 49}`,
    "…and it is the OLDEST lines that go",
  );
  chat.resetChat();
  for (let i = 0; i < 20; i++) chat.logServer(`l${i}`);
  const shown = chat.overlayLines();
  ok(shown.length === chat.OVERLAY_LINES, "the overlay shows a fixed few");
  ok(shown[shown.length - 1].text === "l19", "…newest last, so it reads downward like a transcript");
  chat.tickChat(chat.OVERLAY_FADE_S + 1);
  ok(chat.overlayLines().length === 0, "…and old lines leave the world");
  ok(chat.chatLines().length === 20, "…without leaving the log");
  chat.resetChat();
});

section("the test commands", () => {
  const g = createGame();
  ok(testCommand(g, "hello there") === null && testCommand(g, "constructor") === null && testCommand(g, "/nothing") === null,
    "whatever is no command is something to say");
  testCommand(g, "/map");
  ok(sea().pieces.length === PIECE_KEYS.length, "/map gives every piece");
  setSail(g, "isle");
  testCommand(g, "/land");
  ok(sea().voyage!.left <= 1, "/land ends a voyage");
  testCommand(g, "/hour 0");
  testCommand(g, "/weather storm");
  ok(skyOver("port").light === 0 && skyOver("port").weather === "storm", "/hour and /weather set the sky");
  testCommand(g, "/hour 12");
  testCommand(g, "/weather clear");
  ok(skyOver("port").light === 1 && skyOver("port").weather === null, "either way");
  testCommand(g, "/hour");
  testCommand(g, "/weather");
  testCommand(g, "/awake");
  testCommand(g, "/pet");
  ok(ELEMENTS.every(isAttuned) && companion().offered && companion().sockets === SOCKETS_MAX, "/awake and /pet do what they say");
});
