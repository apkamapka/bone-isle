/**
 * The painted interface for what is plain HTML: the list of characters and the
 * line one writes in. The parts are cut out of the sheet the game has anyway and
 * handed to the style sheet, `ui-button` as `--ui-button` and so on.
 *
 * In a style: `border: 14px solid; border-image: var(--ui-window) 32 fill / 32px stretch`.
 * Until the sheet is here such a line counts for nothing, and the plain one before
 * it holds.
 */
import ui from "../content/sheets/ui.json";
import type { Piece } from "../content/sheets.ts";
import { loadFonts } from "./font.ts";

/** Each is shown twice as big, like the windows in the game. */
const ZOOM = 2;
const PARTS = ["ui-window", "ui-title", "ui-button", "ui-button-over", "ui-button-down", "ui-field", "ui-slot"] as const;
/** The picture behind it all, as it is: the page stretches it. */
const BACKDROP = "ui-start";

function sheet(): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => bad(new Error("no sheet"));
    img.src = `./sheets/${ui.file}.png`;
  });
}

function cut(img: HTMLImageElement, name: string, zoom: number): Promise<string> {
  const at: Piece = (ui.pieces as Record<string, Piece>)[name];
  const c = document.createElement("canvas");
  c.width = at.w * zoom;
  c.height = at.h * zoom;
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  x.drawImage(img, at.x, at.y, at.w, at.h, 0, 0, c.width, c.height);
  return new Promise((ok, bad) => { c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : bad(new Error("no picture")))); });
}

let dressed: Promise<void> | null = null;

/** Dress the page. The class `painted` on it says that it is done. */
export function dressPage(): Promise<void> {
  dressed ??= (async () => {
    const root = document.documentElement;
    const [img] = await Promise.all([sheet(), loadFonts()]);
    await Promise.all([...PARTS.map((n) => [n, ZOOM] as const), [BACKDROP, 1] as const].map(async ([name, zoom]) => {
      root.style.setProperty(`--${name}`, `url(${await cut(img, name, zoom)})`);
    }));
    root.classList.add("painted");
  })().catch(() => { console.warn("the page stays plain: the interface's sheet did not load"); });
  return dressed;
}
