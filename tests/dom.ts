/** Just enough of a browser for the game's own modules to load under Node:
 *  canvases that draw nothing, and pictures and files read from public/. */
import { existsSync, readFileSync } from "node:fs";

const ctxStub = () =>
  new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "measureText") return () => ({ width: 10 });
        if (prop === "createRadialGradient" || prop === "createLinearGradient") return () => ({ addColorStop: () => undefined });
        if (prop === "createImageData") return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        if (prop === "getImageData") return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        return () => undefined;
      },
      set() { return true; },
    },
  );

class FakeCanvas {
  width = 0;
  height = 0;
  style: Record<string, string> = {};
  getContext() { return ctxStub(); }
  addEventListener() { /* noop */ }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1, height: 1 }; }
}

(globalThis as Record<string, unknown>).document = {
  createElement: () => new FakeCanvas(),
  body: { appendChild: () => undefined },
};
(globalThis as Record<string, unknown>).addEventListener = () => undefined;
try {
  Object.defineProperty(globalThis, "navigator", { value: { maxTouchPoints: 0 }, configurable: true });
} catch { /* keep the built-in navigator */ }

const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
};
(globalThis as Record<string, unknown>).AudioContext = class { /* noop */ };

const served = (path: string): URL => new URL(`../public/${path.replace(/^\.?\//, "")}`, import.meta.url);

(globalThis as Record<string, unknown>).Image = class {
  naturalWidth = 0;
  naturalHeight = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(path: string) {
    const there = existsSync(served(path));
    if (there) {
      const png = readFileSync(served(path));
      this.naturalWidth = png.readUInt32BE(16);
      this.naturalHeight = png.readUInt32BE(20);
    }
    queueMicrotask(() => (there ? this.onload?.() : this.onerror?.()));
  }
};
(globalThis as Record<string, unknown>).fetch = (path: string): Promise<unknown> => {
  const ok = existsSync(served(path));
  return Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(JSON.parse(readFileSync(served(path), "utf8"))) });
};

export {};
