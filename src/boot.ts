/** The way into the world. Finds the login the website left in this browser (none: off to the Log
 *  in page), lists the account's characters, enters as the one picked and takes its save from the
 *  database. Only then is main.ts loaded, so nothing of the world runs before the player is
 *  someone. `npm run dev` has no website beside it: there the world simply starts. */
import "./style.css";
import {
  LAST_CHARACTER_KEY, LOGIN_URL, fetchCharacters, freshSession, preselect, refresh, type CharacterRow,
} from "./net/account.ts";
import { enterAs } from "./systems/character.ts";
import { SAVE_UNREADABLE, enterWorld, takeNotice, type EnterResult } from "./net/cloudSave.ts";
import { mountCharList, type CharList } from "./ui/charList.ts";

/** Off to the Log in page; `replace`, so Back does not return to an empty /play/. */
function toLogin(): null {
  location.replace(LOGIN_URL);
  return null;
}

function lastEntered(): string | null {
  try {
    return localStorage.getItem(LAST_CHARACTER_KEY);
  } catch {
    return null;
  }
}

function rememberEntered(id: string): void {
  try {
    localStorage.setItem(LAST_CHARACTER_KEY, id);
  } catch {
    /* storage blocked: the first character is selected next time */
  }
}

/** Until a character is entered; null when the player was sent to log in. */
async function pickCharacter(ui: CharList): Promise<CharacterRow | null> {
  for (;;) {
    ui.loading("Loading characters…");
    try {
      let s = await freshSession();
      if (!s) return toLogin();
      let rows = await fetchCharacters(s);
      if (rows === "login") {
        // Refused although it looked fresh (revoked, logged out elsewhere): one refresh, then log in again.
        s = await refresh(s);
        rows = s ? await fetchCharacters(s) : "login";
        if (rows === "login") return toLogin();
      }
      if (rows.length === 0) {
        ui.empty();
        return await new Promise<never>(() => {}); // only the way out to the account page ends this
      }
      const picked = await ui.list(rows, preselect(rows, lastEntered()));
      rememberEntered(picked.id);
      return picked;
    } catch {
      await ui.error("The server could not be reached.");
    }
  }
}

/** The database's entry for this character, with one refresh if the login was refused. */
async function enterWorldAs(id: string): Promise<EnterResult> {
  let s = await freshSession();
  if (!s) return "login";
  let r = await enterWorld(s, id);
  if (r === "login") {
    s = await refresh(s);
    r = s ? await enterWorld(s, id) : "login";
  }
  return r;
}

/** Until a character is in the world with its save; null when the player was sent to log in. */
async function enterCharacter(ui: CharList): Promise<CharacterRow | null> {
  for (;;) {
    const picked = await pickCharacter(ui);
    if (!picked) return null;
    enterAs(picked);
    ui.loading("Entering the world…");
    let r: EnterResult;
    try {
      r = await enterWorldAs(picked.id);
    } catch {
      await ui.error("The server could not be reached.");
      continue;
    }
    if (r === "ok") return picked;
    if (r === "login") return toLogin();
    await ui.error("This character can no longer be played.");
  }
}

async function boot(): Promise<void> {
  let ui: CharList | null = null;
  if (!import.meta.env.DEV) {
    ui = mountCharList();
    // Why the world was left last time, when it was not the player's choice.
    const notice = takeNotice();
    if (notice) await ui.notice(notice);
    if (!(await enterCharacter(ui))) return;
  }
  try {
    await (await import("./main.ts")).ready;
  } catch (err) {
    if (!ui) throw err;
    await ui.error(err instanceof Error && err.message === SAVE_UNREADABLE
      ? "This character's save could not be read."
      : "The game could not be loaded.");
    location.reload();
    return;
  }
  ui?.close();
}

void boot();
