// Produce a single offline file. No server, import map, or runtime downloads.
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const { outputFiles } = await build({
  entryPoints: ["game.js"],
  bundle: true,
  minify: true,
  write: false,
  loader: { ".webp": "dataurl", ".mp3": "dataurl" },
  target: "es2020",
});
const html = await readFile("template.html", "utf8");
const font = await readFile("node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2");
const css = (await readFile("game.css", "utf8")).replace("FONT_DATA", font.toString("base64"));
const license =
  (await readFile("node_modules/three/LICENSE", "utf8")) +
  (await readFile("node_modules/@fontsource/archivo-black/LICENSE", "utf8"));
await mkdir("dist", { recursive: true });
await writeFile(
  "dist/index.html",
  html
    .replace("/*styles*/", () => css)
    .replace("<!--game-->", () => `<!-- Three.js\n${license} -->\n<script>${outputFiles[0].text}</script>`)
);
