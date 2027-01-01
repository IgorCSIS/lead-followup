import { defineConfig } from "vite";

/**
 * Vite config.
 *
 * `base` is relative, so the same build works on GitHub Pages under the repo
 * name, on a custom domain, and when opened from any folder.
 */
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    // The whole app is a few KB of templates plus PapaParse. Inlining the
    // small assets keeps the request count down on a phone.
    assetsInlineLimit: 0,
  },
});
