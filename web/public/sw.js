// 인터넷이 없을 때 저장해 둔 화면을 보여 준다. 저장은 src/lib/offline.ts와 함께 한다.
// 주소의 v는 배포본 번호다. 배포본마다 캐시를 따로 써서 화면과 코드가 섞이지 않는다.
const CACHE = `meslap-web-${new URL(self.location.href).searchParams.get("v")}`;
const SLOW_NETWORK = 4000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const saved = (path) => caches.match(path, { ignoreVary: true, ignoreSearch: true });

async function store(path, response) {
  const cache = await caches.open(CACHE);
  await cache.put(path, response);
}

/** 이름에 내용 번호가 붙은 파일은 바뀌지 않으므로 저장본을 먼저 쓴다. */
async function asset(event, path) {
  const hit = await saved(path);
  if (hit) return hit;
  const response = await fetch(event.request);
  if (response.status === 200) event.waitUntil(store(path, response.clone()));
  return response;
}

/** 화면은 새것을 먼저 받고, 끊겼거나 너무 느리면 저장본을 보여 준다. */
async function page(event, path) {
  const network = fetch(event.request).then((response) => {
    if (response.ok && !response.redirected) event.waitUntil(store(path, response.clone()));
    return response;
  });
  const slow = new Promise((resolve) => setTimeout(resolve, SLOW_NETWORK)).then(() => saved(path));
  try {
    return (await Promise.race([network, slow])) ?? (await network);
  } catch {
    return (await saved(path)) ?? (await saved("/offline")) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(page(event, pathname));
  else if (/^\/(_next\/static|covers)\//.test(pathname)) event.respondWith(asset(event, pathname));
});
