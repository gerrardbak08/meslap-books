// 아이폰 앱에 들어갈 화면(out 폴더)을 컴퓨터에서 앱과 같은 규칙으로 열어 본다.
// 쓰는 법: npm run build:app 다음에 node scripts/serve-app.mjs [포트]
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileFor } from "./app-routes.mjs";

const root = path.resolve(import.meta.dirname, "../out");
const port = Number(process.argv[2] ?? 3000);
const types = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const has = (file) => {
  const full = path.join(root, file);
  return full.startsWith(root + path.sep) && statSync(full, { throwIfNoEntry: false })?.isFile() === true;
};

createServer((request, response) => {
  const file = fileFor(decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname), has);
  if (!has(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream" });
  createReadStream(path.join(root, file)).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`앱 화면 미리 보기: http://localhost:${port}`));
