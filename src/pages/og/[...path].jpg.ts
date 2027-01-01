import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { assetUrl, postUrl, previewPath, projectUrl } from "../../lib/content";
import { drawPreviewCard, type PreviewCard } from "../../lib/preview-card";

// For posts without a cover.
const defaultCover = "photos/2026-11-15-gateway-and-dog.jpg";
// A cover that starts with "/" is in public. Any other cover is in src/assets.
const coverFile = (cover = defaultCover) => (cover.startsWith("/") ? `public${cover}` : `src/assets/${cover}`);
const pathFor = (url: string) => previewPath(url).replace(/^\/og\/|\.jpg$/g, "");

export async function getStaticPaths() {
  const posts = await getCollection("blog", ({ data }) => import.meta.env.DEV || !data.draft);
  const projects = await getCollection("projects");
  const cards: [string, PreviewCard][] = [
    ["site", { title: "Aakash Bakhle", image: "src/assets/preview/amsterdam.jpg" }],
    ...posts.map((post): [string, PreviewCard] => [
      pathFor(postUrl(post)),
      { title: post.data.title, image: coverFile(post.data.cover) },
    ]),
    ...projects.map((project): [string, PreviewCard] => [
      pathFor(projectUrl(project)),
      { title: project.data.title, image: `public${assetUrl(project.data.img)}`, layout: "side" },
    ]),
  ];
  return cards.map(([path, card]) => ({ params: { path }, props: { card } }));
}

export const GET: APIRoute<{ card: PreviewCard }> = async ({ props }) =>
  new Response(new Uint8Array(await drawPreviewCard(props.card)), { headers: { "Content-Type": "image/jpeg" } });
