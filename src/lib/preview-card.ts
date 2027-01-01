// Draws the picture that social sites and chat apps show when someone shares a link.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import satori from "satori";
import sharp, { type OverlayOptions } from "sharp";
import { previewSize } from "./content";

const { width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT } = previewSize;

const SIDE_WIDTH = 560;
const SIDE_MARGIN = 30;
// WhatsApp wants preview images under 600 KB.
const MAX_BYTES = 600_000;

export interface PreviewCard {
  title: string;
  // A file path from the top of the repository.
  image: string;
  // "full" puts the title over the image. "side" shows the whole image on the right.
  layout?: "full" | "side";
}

const fontFile = (name: string) => readFile(join(process.cwd(), "node_modules/@fontsource", name));
const fonts = Promise.all([
  fontFile("ibm-plex-sans/files/ibm-plex-sans-latin-700-normal.woff"),
  fontFile("ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff"),
  // This one has the ₹ sign.
  fontFile("ibm-plex-sans/files/ibm-plex-sans-latin-ext-700-normal.woff"),
]);

const box = (style: Record<string, unknown>, children?: unknown) => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
});

export async function drawPreviewCard({ title, image, layout = "full" }: PreviewCard) {
  const [bold, regular, boldExtra] = await fonts;
  const full = layout === "full";
  const textWidth = full ? 620 : PREVIEW_WIDTH - SIDE_WIDTH - 140;
  const fontSize = title.length > 60 ? 56 : !full || title.length > 40 ? 64 : 76;

  // A short title fits on one line, so the shade behind it can start lower and leave more of the photo clear.
  const shade =
    title.length <= 20
      ? "rgba(0,0,0,0) 50%, rgba(0,0,0,0.5) 75%, rgba(0,0,0,0.8)"
      : "rgba(0,0,0,0) 25%, rgba(0,0,0,0.55) 62%, rgba(0,0,0,0.85)";

  const text = [
    box(
      { fontWeight: 700, fontSize, lineHeight: 1.1, letterSpacing: "-0.03em", width: textWidth, textWrap: "balance" },
      title
    ),
    box({ fontSize: 30, marginTop: 24, color: full ? "#ffffff" : "#0a46d8" }, "aakashb.xyz"),
  ];
  const card = box(
    {
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      boxSizing: "border-box",
      flexDirection: "column",
      justifyContent: full ? "flex-end" : "space-between",
      padding: "64px 70px",
      color: full ? "#ffffff" : "#171717",
      ...(full ? { backgroundImage: `linear-gradient(to bottom, ${shade})` } : { borderLeft: "20px solid #0a46d8" }),
    },
    text
  );
  const svg = await satori(card as Parameters<typeof satori>[0], {
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    fonts: [
      { name: "Sans", data: bold, weight: 700 },
      { name: "Sans", data: regular, weight: 400 },
      { name: "Sans Extra", data: boldExtra, weight: 700 },
    ],
  });

  const layers: OverlayOptions[] = [];
  if (full) {
    const photo = sharp(join(process.cwd(), image)).autoOrient();
    layers.push({ input: await photo.resize(PREVIEW_WIDTH, PREVIEW_HEIGHT).toBuffer() });
  } else {
    const picture = await sharp(join(process.cwd(), image))
      .autoOrient()
      .resize(SIDE_WIDTH - 2 * SIDE_MARGIN, PREVIEW_HEIGHT - 2 * SIDE_MARGIN, {
        fit: "contain",
        background: "#e9edf5",
      })
      .extend({ top: SIDE_MARGIN, bottom: SIDE_MARGIN, left: SIDE_MARGIN, right: SIDE_MARGIN, background: "#e9edf5" })
      .toBuffer();
    layers.push({ input: picture, left: PREVIEW_WIDTH - SIDE_WIDTH, top: 0 });
  }
  layers.push({ input: Buffer.from(svg) });

  const jpeg = await sharp({
    create: { width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT, channels: 3, background: "#ffffff" },
  })
    .composite(layers)
    .jpeg({ quality: 85 })
    .toBuffer();
  if (jpeg.length > MAX_BYTES) throw new Error(`The preview image for "${title}" is over ${MAX_BYTES} bytes`);
  return jpeg;
}
