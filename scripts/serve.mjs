import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};
const port = Number(process.env.KR_PORT ?? 4173);

createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname)
      .replace(/^\/kr(?=\/|$)/, "").replace(/^\//, "");
    const name = path || "index.html";
    const file = resolve(root, name);
    const publicFile = name === "index.html" || /^(assets|data)\/(?:[a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*$/i.test(name);
    const type = types[extname(name).toLowerCase()];
    if (!publicFile || !type || !file.startsWith(`${resolve(root)}${sep}`)) {
      response.writeHead(404).end("Not found");
      return;
    }
    const contents = await readFile(file);
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    response.end(request.method === "HEAD" ? undefined : contents);
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof URIError) response.writeHead(404).end("Not found");
    else response.writeHead(500).end("Unable to read the file");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Romance Club: http://127.0.0.1:${port}/kr/`);
});
