import { readFile } from "node:fs/promises";

export async function GET() {
  const game = await readFile("indian-highway-drive/dist/index.html", "utf8");
  return new Response(game, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
