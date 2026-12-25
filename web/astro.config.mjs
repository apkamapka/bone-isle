import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { LIBRARY_OPEN } from "./src/site.ts";

/*
 * xebeka.com — a static site. The game is not part of it: `npm run build:site`
 * in the repo root builds this first and then the game into dist/play, so one
 * deploy carries both and they share an origin and a login.
 */

/*
 * Pages that carry <meta name="robots" content="noindex">: the account forms
 * and the account panel. A sitemap that lists a page the page itself refuses
 * would only earn a warning in Search Console, so they stay out of it, and so
 * do the library's shelves while they are closed. Every other page goes in on
 * its own. The game at /play/ is built after this, by Vite, so it never enters.
 */
const NOINDEX = ["/account/", "/auth/google/", "/confirm/", "/login/", "/reset-password/", "/signup/"];

export default defineConfig({
  site: "https://xebeka.com",
  output: "static",
  build: { format: "directory" },
  integrations: [sitemap({
    filter: (page) => {
      const path = new URL(page).pathname;
      return !NOINDEX.includes(path) && (LIBRARY_OPEN || !/^\/library\/./.test(path));
    },
  })],
});
