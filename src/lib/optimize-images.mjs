// Posts and projects use plain <img> tags for files in public/img, which Astro copies
// as they are. After the build, this makes small WebP versions of those files and points
// the tags at them. It also adds the image size, so the text does not jump as images load.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const WIDTHS = [320, 480, 960, 1440];
const TAG = /<img\b[^>]*?\ssrc="(\/img\/[^"]+\.(?:png|jpe?g))"[^>]*>/gi;

async function convert(root, src) {
  const file = join(root, decodeURIComponent(src));
  // scripts/check-build.mjs reports missing files.
  if (!existsSync(file)) return undefined;
  const source = await readFile(file);
  const { autoOrient } = await sharp(source).metadata();
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 10);
  const name = src
    .split("/")
    .pop()
    .replace(/\.\w+$/, "")
    .replace(/[^\w-]+/g, "-");
  const widths = [...new Set(WIDTHS.map((width) => Math.min(width, autoOrient.width)))];
  const files = await Promise.all(
    widths.map(async (width) => {
      const url = `/_astro/${name}.${hash}.${width}.webp`;
      await sharp(source).autoOrient().resize({ width }).webp({ quality: 85 }).toFile(join(root, url));
      return { url, width };
    })
  );
  return { files, width: autoOrient.width, height: autoOrient.height };
}

export const optimizeImages = () => ({
  name: "optimize-images",
  hooks: {
    "astro:build:done": async ({ dir, logger }) => {
      const root = fileURLToPath(dir);
      await mkdir(join(root, "_astro"), { recursive: true });
      const pages = (await readdir(root, { recursive: true })).filter((name) => name.endsWith(".html"));
      const converted = new Map();

      for (const page of pages) {
        const html = await readFile(join(root, page), "utf8");
        const sources = [...html.matchAll(TAG)].map((match) => match[1]);
        for (const src of sources) if (!converted.has(src)) converted.set(src, await convert(root, src));

        const output = html.replace(TAG, (tag, src) => {
          const image = converted.get(src);
          if (!image || /\ssrcset=/.test(tag)) return tag;
          const fallback = image.files.findLast(({ width }) => width <= 960) ?? image.files[0];
          const extra = [`srcset="${image.files.map(({ url, width }) => `${url} ${width}w`).join(", ")}"`];
          if (!/\ssizes=/.test(tag)) extra.push('sizes="(min-width: 720px) 680px, 100vw"');
          if (!/\swidth=/.test(tag)) extra.push(`width="${image.width}" height="${image.height}"`);
          return tag.replace(`src="${src}"`, `src="${fallback.url}" ${extra.join(" ")}`);
        });
        if (output !== html) await writeFile(join(root, page), output);
      }
      logger.info(`Made WebP versions of ${[...converted.values()].filter(Boolean).length} images`);
    },
  },
});
