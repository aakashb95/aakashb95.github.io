import { readdirSync } from "node:fs";
import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { satteri } from "@astrojs/markdown-satteri";
import { gistPlugin } from "./src/lib/gist-plugin.mjs";
import { optimizeImages } from "./src/lib/optimize-images.mjs";

// Keep the photos page out of the sitemap until src/assets/photos/ has a photo.
const hasPhotos = readdirSync("./src/assets/photos").some((name) => /\.(jpe?g|png|webp|avif)$/i.test(name));

export default defineConfig({
  site: "https://www.aakashb.xyz",
  output: "static",
  devToolbar: { enabled: false },
  publicDir: "./public",
  integrations: [sitemap({ filter: (page) => hasPhotos || !page.endsWith("/photos/") }), mdx(), optimizeImages()],
  // ==words== become <mark class="gist"> for Skim mode, in .md and .mdx posts.
  markdown: {
    processor: satteri({ mdastPlugins: [gistPlugin] }),
    shikiConfig: { theme: "github-dark-default", wrap: true },
  },
  build: {
    assets: "_astro",
    // The styles are small, so put them in the page instead of making it wait for another request.
    inlineStylesheets: "always",
  },
});
