/** xebeka.com: what its scripts decide, and the tables the library is written from. */
import { ok, section } from "./kit.ts";
import { collectGameData } from "../tools/export-data.ts";
import { dashed } from "../src/gfx/icons.ts";

section("what the account forms say", async () => {
  const AE = await import("../web/src/lib/auth-errors.ts");
  ok(
    AE.authErrorMessage({ code: "invalid_credentials", status: 400 }) === "Wrong email or password.",
    "a wrong password reads as one",
  );
  ok(
    AE.authErrorMessage({
      code: "over_email_send_rate_limit",
      status: 429,
      message: "For security purposes, you can only request this after 37 seconds.",
    }) === "Wait 37 seconds before asking for another email.",
    "the one-minute email cooldown says how long to wait",
  );
  ok(
    AE.authErrorMessage({ name: "AuthRetryableFetchError", status: 0 }).startsWith("Could not reach the server"),
    "no connection reads as no connection",
  );
  ok(
    AE.authErrorMessage({ code: "captcha_failed", status: 400 }).includes("challenges.cloudflare.com"),
    "a failed bot check says what a blocker must allow",
  );
  ok(
    AE.authErrorMessage({ code: "brand_new_code", status: 418 }).includes("(brand_new_code)") &&
      AE.authErrorMessage({}).includes("kontakt@xebeka.com"),
    "an error we have no words for names its code and where to write",
  );
  ok(
    AE.isExpiredLink({ code: "otp_expired", status: 403 }) &&
      !AE.isExpiredLink({ name: "AuthRetryableFetchError", status: 0 }),
    "a spent link is told apart from a dropped connection",
  );
  ok(
    AE.safeNext("/play/") === "/play/" &&
      ["//evil.example", "https://evil.example", "/\\evil.example", "", null].every((n) => AE.safeNext(n) === "/"),
    "after logging in the site only ever goes to its own pages",
  );
  ok(
    AE.emailLooksValid("ana@example.com") &&
      !AE.emailLooksValid("ana@example") &&
      !AE.emailLooksValid("an a@example.com"),
    "an obviously broken address is caught before the server",
  );
});

section("Continue with Google", async () => {
    const G = await import("../web/src/lib/google.ts");
    ok(
      /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(G.GOOGLE_CLIENT_ID),
      "the site names itself to Google by its public Client ID",
    );
    const out = new URL(
      G.googleAuthUrl({ redirectUri: "https://xebeka.com/auth/google/", state: "s1", hashedNonce: "ab12" }),
    );
    ok(
      out.origin + out.pathname === "https://accounts.google.com/o/oauth2/v2/auth",
      "the button leaves for Google's own sign-in page",
    );
    ok(
      out.searchParams.get("response_type") === "id_token" &&
        out.searchParams.get("redirect_uri") === "https://xebeka.com/auth/google/" &&
        G.GOOGLE_RETURN_PATH === "/auth/google/",
      "...which answers with an ID token at /auth/google/, on our own domain",
    );
    ok(out.searchParams.get("scope") === "openid email", "only the email address is asked for: no name, no picture");
    ok(
      out.searchParams.get("state") === "s1" &&
        out.searchParams.get("nonce") === "ab12" &&
        out.searchParams.get("prompt") === "select_account",
      "each trip carries its state and hashed nonce, and lets the player pick the account",
    );
    ok(
      (await G.sha256Hex("abc")) === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      "the nonce is hashed the way Supabase checks it: SHA-256 in lowercase hex",
    );
    const back = G.parseGoogleReturn("#state=s1&id_token=h.p.s&authuser=0");
    ok(
      back.idToken === "h.p.s" && back.state === "s1" && back.error === null,
      "the answer is read from after the #, which no server ever sees",
    );
    ok(G.parseGoogleReturn("#error=access_denied&state=s1").error === "access_denied", "...and so is a cancel");
    const trip = JSON.stringify({ state: "s1", nonce: "n1", next: "/terms/", at: 1000 });
    ok(
      G.matchPending(trip, "s1", 2000)?.nonce === "n1" && G.matchPending(trip, "s1", 2000)?.next === "/terms/",
      "an answer to the trip that left from here goes through, to where the player was heading",
    );
    ok(
      G.matchPending(trip, "s2", 2000) === null &&
        G.matchPending(null, "s1", 2000) === null &&
        G.matchPending("{oops", "s1", 2000) === null,
      "an answer that did not start here, or whose trip is gone, is refused",
    );
    ok(G.matchPending(trip, "s1", 1000 + G.PENDING_MAX_MS + 1) === null, "...and so is one that took too long");
    ok(
      G.matchPending(JSON.stringify({ state: "s1", nonce: "n1", next: "//evil.example", at: 1000 }), "s1", 2000)
        ?.next === "/",
      "the landing page after Google is always one of ours",
    );
  },
);

section("names and the account panel", async () => {
  const C = await import("../web/src/lib/characters.ts");
  ok(
    C.checkName("  ana   silva ").ok && C.checkName("  ana   silva ").name === "Ana Silva",
    "a name is tidied the way the server tidies it",
  );
  ok(C.checkName("mARY ann LEE").name === "Mary Ann Lee", "...capitals included");
  ok(!C.checkName("ab").ok && !C.checkName("Abcdefghij Klmnopqrst").ok, "3 to 20 characters, spaces counted");
  ok(!C.checkName("R2D2").ok && !C.checkName("Zoë").ok && !C.checkName("Ana-Maria").ok, "letters A to Z only");
  ok(
    !C.checkName("Ana B Cid").ok && !C.checkName("An Bo Cy Do").ok && C.checkName("Bo Lee").ok,
    "one to three words of at least two letters",
  );
  ok(
    C.rpcErrorMessage({ message: "NAME_TAKEN" }) === "Someone already has this name. Choose another." &&
      C.rpcErrorMessage({ message: "CHAR_LIMIT" }).includes("5 characters"),
    "...a taken name and the five-character limit among them",
  );
  ok(
    C.rpcErrorMessage({ message: "TypeError: Failed to fetch" }).startsWith("Could not reach the server"),
    "a dropped connection reads as one",
  );
  ok(
    C.rpcErrorMessage({ code: "PGRST202", message: "Could not find the function" }).includes("(PGRST202)"),
    "anything else names its code",
  );
  ok(
    C.hasPassword({ app_metadata: { providers: ["email"] } }) &&
      !C.hasPassword({ app_metadata: { providers: ["google"] } }) &&
      C.hasPassword({ app_metadata: { providers: ["google"] }, user_metadata: { password_set: true } }),
    "an email account has a password; a Google one has one once its player sets it",
  );
  ok(
    C.signInMethod({ app_metadata: { providers: ["google"] } }) === "You log in with Google." &&
      C.signInMethod({ app_metadata: { providers: ["email", "google"] } }) ===
        "You log in with Google, or with your email and password.",
    "the panel says how the player logs in",
  );
  ok(C.formatDay("2026-10-08T12:00:00Z") === "8 October 2026", "days are written out, day first");
});

section("news dates and order", async () => {
  const NW = await import("../web/src/lib/news.ts");
  ok(
    NW.newsDate(new Date("2026-10-03")) === "3 October 2026" && NW.newsIso(new Date("2026-10-03")) === "2026-10-03",
    "dates read 3 October 2026, like the rest of the site, in every time zone",
  );
  const order = NW.byNewest([
    { id: "b", data: { date: new Date("2026-10-03") } },
    { id: "old", data: { date: new Date("2026-09-01") } },
    { id: "new", data: { date: new Date("2026-10-10") } },
    { id: "a", data: { date: new Date("2026-10-03") } },
  ])
    .map((p) => p.id)
    .join(",");
  ok(order === "new,a,b,old", "the newest come first, and two from the same day keep a fixed order");
});

section("the tables the library is written from", async () => {
  const LB = await import("../web/src/lib/library.ts");
  const d = collectGameData();
  const items = new Set(d.items.map((i) => i.key));
  const people = new Set(d.npcs.map((n) => n.key));
  const kinds = new Set(d.monsters.map((m) => m.kind));
  ok(d.items.every((i) => i.sources.length > 0), "an item is listed when something hands it out");
  ok(!d.items.some((i) => ["levelStone", "skillStone"].includes(i.key)), "the TEST stones are not");
  ok(d.monsters.every((m) => m.loot.every((l) => items.has(l.item))), "every drop has a page to link to");
  ok(d.items.every((i) => i.sellTo.every((s) => people.has(s.npc) && s.price > 0)), "and every buyer");
  ok(d.items.every((i) => i.sources.every((s) => !("npc" in s) || people.has(s.npc))), "and every seller");
  ok(d.tasks.every((t) => t.creatures.every((k) => kinds.has(k))), "and every hunted creature");
  ok(d.items.filter((i) => i.category === "crystal").every((i) => i.crystalSpec), "every crystal says what it does");
  const pages = [...d.items.map((i) => LB.itemHref(i)), ...d.monsters.map((m) => LB.creatureUrl(m.kind)), ...d.npcs.map((n) => LB.npcUrl(n.key))];
  ok(new Set(pages).size === pages.length, "no two pages share an address");
  ok(LB.slugOf("fireImp") === dashed("fireImp"), "which is spelled like the pictures are");
});

section("how the library puts things", async () => {
  const LB = await import("../web/src/lib/library.ts");
  const bands: [number, string][] = [[1, "Always"], [0.9, "Common"], [0.2, "Common"], [0.19, "Uncommon"], [0.05, "Uncommon"],
    [0.049, "Semi-rare"], [0.01, "Semi-rare"], [0.0099, "Rare"], [0.005, "Rare"], [0.0049, "Very rare"]];
  for (const [chance, word] of bands) ok(LB.rarityLabel(chance) === word, `${chance} reads ${word}`);
  ok(LB.num(32000) === "32,000" && LB.span([1, 3]) === "1–3" && LB.span([2, 2]) === "2", "thousands marks and ranges");
  ok(LB.taken(0.5) === "50%" && LB.tilesPerSecond(48) === "1.5" && LB.duration(180) === "3 min", "shares, speeds and times");
  ok(LB.listOf(["A", "B", "C"]) === "A, B and C" && LB.listOf(["A"]) === "A", "lists read like English");
  ok(LB.fitScale(64, 240) === 3 && LB.fitScale(128, 240) === 1 && LB.fitScale(64, 128, 2) === 2, "a figure is drawn at a whole scale");
  const sheet = { file: "actors/x.png", w: 448, h: 1344, frame: 64, idleY: 128, walkY: 384, walkFrames: 6, cycleS: 1 };
  ok(LB.spriteVars(sheet, 2).includes("--y: -256px") && LB.spriteVars(sheet, 2, true).includes("--y: -768px"), "standing on one row, walking on another");
  const icon = { file: "sheets/items.png", x: 32, y: 64, w: 32, h: 32, sheetW: 128, sheetH: 128 };
  ok(LB.iconStyle(icon, 64).includes("-64px -128px / 256px 256px"), "an icon is cut from its sheet at any size");
  ok(LB.SECTIONS.map((s) => s.label).join() === "Creatures,Items,NPCs,Crystals", "four shelves, and no map of where it is safe");
});
