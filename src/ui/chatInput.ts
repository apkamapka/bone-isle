/** The chat input field: A real DOM `<input>` laid over the canvas, not something drawn on it — and
 *  that is the whole design, not an implementation shortcut. */

import { dressPage } from "./pageArt.ts";

export interface ChatInputHooks {
  /** The player pressed Enter with something typed. */
  send(text: string): void;
  /** Escape, or a tap outside. */
  cancel(): void;
}

interface ChatInputHandle {
  open(prefill?: string): void;
  close(): void;
  isOpen(): boolean;
  /** Where the field currently sits, in CSS px from the top of the layout
   *  viewport — so the game can lift the log above it. Zero when closed. */
  topCss(): number;
}

/** The no-op handle used headlessly and before `initChatInput` runs. */
const NULL_HANDLE: ChatInputHandle = {
  open: () => undefined,
  close: () => undefined,
  isOpen: () => false,
  topCss: () => 0,
};

let handle: ChatInputHandle = NULL_HANDLE;

/** Monotonic ms, falling back to the wall clock where `performance` is absent. */
function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/** The live handle. Safe to call before init — it simply does nothing. */
export function chatInput(): ChatInputHandle {
  return handle;
}

/** Build the field and attach it to the document. */
export function initChatInput(hooks: ChatInputHooks): void {
  if (typeof document === "undefined" || !document.body || !document.createElement) return;

  const wrap = document.createElement("div");
  const label = document.createElement("span");
  const field = document.createElement("input") as HTMLInputElement;

  wrap.style.cssText = [
    "position:fixed", "left:0", "right:0", "display:none",
    "box-sizing:border-box", "padding:6px 8px",
    "background:rgba(20,25,13,.97)",
    "border-top:2px solid #8a6a26",
    "align-items:center", "gap:8px", "z-index:50",
  ].join(";");

  /* A plain label, not a button. */
  label.style.cssText = [
    "font:400 28px/1 'Jersey 10','Courier New',monospace", "color:#ffe9a8",
    "flex:0 0 auto", "user-select:none", "padding:0 4px", "white-space:nowrap",
  ].join(";");
  label.textContent = "SAY";

  field.type = "text";
  field.maxLength = 200;
  // A phone keyboard that autocapitalises and autocorrects a game chat is a
  // phone keyboard that turns "ty" into "Try" mid-trade.
  field.autocapitalize = "off";
  field.autocomplete = "off";
  field.spellcheck = false;
  field.setAttribute("enterkeyhint", "send");
  field.style.cssText = [
    "flex:1 1 auto", "min-width:0",
    "font:400 28px/1 'Jersey 10','Courier New',monospace", "color:#f3eedd",
    "background:none", "outline:none", "border-radius:0", "padding:0 4px",
    "border:9px solid #14190c", "border-image:var(--ui-field) 16 fill/16px repeat",
  ].join(";");

  wrap.appendChild(label);
  wrap.appendChild(field);
  document.body.appendChild(wrap);
  void dressPage();

  let open = false;
  let topCss = 0;
  /**
   * When the field was opened, in ms. See the blur handler below.
   */
  let openedAt = -Infinity;
  /** How long after opening a blur is treated as the browser's doing rather than the player's. */
  const OPEN_GRACE_MS = 250;

  /** Sit the field on the bottom edge of the VISUAL viewport. */
  const place = (): void => {
    if (!open) return;
    const vv = (window as unknown as { visualViewport?: VisualViewport }).visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    const off = vv ? vv.offsetTop : 0;
    const bottom = Math.max(0, window.innerHeight - (h + off));
    wrap.style.bottom = `${bottom}px`;
    topCss = h + off - wrap.offsetHeight;
  };

  const vv = (window as unknown as { visualViewport?: VisualViewport }).visualViewport;
  vv?.addEventListener("resize", place);
  vv?.addEventListener("scroll", place);
  addEventListener("resize", place);

  field.addEventListener("keydown", (e: KeyboardEvent) => {
    // The game's own hotkeys must not fire while typing: `w` is walk north and
    // also the first letter of half the words in the language.
    e.stopPropagation();
    if (e.key === "Enter") {
      const text = field.value;
      field.value = "";
      hooks.send(text);
    } else if (e.key === "Escape") {
      field.value = "";
      hooks.cancel();
    }
  });
  field.addEventListener("keyup", (e: KeyboardEvent) => e.stopPropagation());
  field.addEventListener("keypress", (e: KeyboardEvent) => e.stopPropagation());
  /** Losing focus closes it. On a phone that is the "hide keyboard" gesture, and a field left
   *  behind after its keyboard is gone is a field that has eaten the bottom of the screen for
   *  nothing. */
  field.addEventListener("blur", () => {
    if (!open) return;
    if (now() - openedAt < OPEN_GRACE_MS) {
      // Next task, not this one: refocusing inside a blur handler is refused
      // outright by some browsers and silently ignored by others.
      setTimeout(() => { if (open) field.focus(); }, 0);
      return;
    }
    hooks.cancel();
  });

  handle = {
    open(prefill = "") {
      open = true;
      openedAt = now();
      wrap.style.display = "flex";
      field.value = prefill;
      place();
      field.focus();
      // Some mobile browsers only raise the keyboard on a focus that happens
      // inside the gesture; a second focus on the next frame catches the rest.
      requestAnimationFrame(() => { if (open) { field.focus(); place(); } });
    },
    close() {
      open = false;
      topCss = 0;
      wrap.style.display = "none";
      field.blur();
    },
    isOpen: () => open,
    topCss: () => topCss,
  };
}
