// Serve only the standalone game on the local network.
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { readFile } from "node:fs/promises";

const interfaces = networkInterfaces();
const wifi = [...(interfaces.en0 || []), ...Object.values(interfaces).flat()].find(
  ({ family, internal, address }) =>
    family === "IPv4" && !internal && /^(192\.168|10\.\d+|172\.(1[6-9]|2\d|3[01]))\./.test(address)
);
const host = wifi?.address || "127.0.0.1";
const game = new URL("./dist/index.html", import.meta.url);
const server = createServer(async (req, res) => {
  if (!["GET", "HEAD"].includes(req.method) || !["/", "/index.html"].includes(req.url)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const html = await readFile(game);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
  } catch {
    res.writeHead(503).end("Run npm run build to create the game.");
  }
});
server.listen(4848, host, () => {
  if (!wifi) console.log("No private network found. Connect to Wi-Fi and restart to play on your phone.");
  console.log(`Open http://${host}:4848/ to play. Press Ctrl+C to stop.`);
});
