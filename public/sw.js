/**
 * v2.4.0 — Service Worker
 *
 * 策略（v2.4.0 重构，修掉「刷新 /sports/Hiking 出现裸 Offline 文本」）：
 *   1. 导航请求 (mode=navigate, SPA 深链接) — network-first
 *      成功: 返回网络 HTML 并把 App Shell 存到 cache('/')
 *      失败: 回退 cache('/') 让 SPA router 接管；再失败才给 HTML 错误页
 *      ⚠️ 绝不能把纯文本 'Offline' 当导航响应 —— 浏览器会直接显示那两个字
 *   2. JSON 数据 (activities.json 等) — stale-while-revalidate
 *      离线且无缓存: 返回合法空 JSON，而不是文本 Offline
 *   3. 同源静态资源 — stale-while-revalidate
 *      离线且无缓存: 返回 404 空响应（资源加载失败，不污染页面）
 *   4. /api/* — network-only (LLM 调用不缓存)
 *
 * 版本：sports-fair-v2.4.2 —— bump 触发旧 cache 清理
 *   v2.4.2: 修「浏览器一直显示旧数据(如停在 12-02)」——数据编译进带 hash 的
 *           JS bundle，旧 SW 缓存把旧 HTML/bundle 留住；bump 版本触发 activate
 *           清理全部旧 cache，配合 main.tsx 的 controllerchange 自动 reload 拉新数据。
 *   v2.4.1: SVG 改 network-first，修 /health Dashboard 空白；
 *           SVG 不再走 stale-while-revalidate 的空响应回退。
 *
 * 历史坑:
 *   v2.3.3 及之前所有请求(含 HTML 导航)都走 staleWhileRevalidate。
 *   SPA 深链接 /sports/Hiking 从没被 precache → cache miss → 走网络 →
 *   网络抖动 fetch 失败 → catch 里 new Response('Offline', {status:503})
 *   → 浏览器把裸文本 Offline 当整页渲染。
 *   另外旧 HTML 引用旧 hash 的 JS, 部署新版本后旧 hash 404 → 白屏。
 */
const CACHE_VERSION = 'sports-fair-v2.4.2';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/images/favicon.png',
  '/images/favicon-1024.png',
  '/images/og-image.png',
];

const DATA_URL_PATTERNS = [
  /\/activities\.json/,
  /\/health_stats\.json/,
  /\/training_advice\.json/,
  /\/training_load\.json/,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      // 单个 precache 失败不能拖垮整个 SW 安装
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) => cache.add(url).catch(() => undefined))
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== STATIC_CACHE && name !== DATA_CACHE)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  // API 请求：network-only
  if (url.pathname.startsWith('/api/')) return;

  // SVG 资源：network-first。
  // health.svg 这类 Dashboard 图是构建产物（带 hash），不需要 stale-while-revalidate。
  // 之前走静态资源策略时，网络抖动 + cache miss → 返回 404 空响应 → <object> 白屏。
  if (url.pathname.endsWith('.svg')) {
    event.respondWith(networkFirstAsset(request));
    return;
  }

  // ---- 1. 导航请求 (SPA 深链接)：network-first ----
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // ---- 2. JSON 数据：stale-while-revalidate ----
  if (DATA_URL_PATTERNS.some((p) => p.test(url.pathname))) {
    event.respondWith(staleWhileRevalidate(request, DATA_CACHE, 'json'));
    return;
  }

  // ---- 3. 同源静态资源：stale-while-revalidate ----
  event.respondWith(staleWhileRevalidate(request, STATIC_CACHE, 'asset'));
});

/** 导航：先网络，失败回退 App Shell，绝不给裸文本 Offline */
async function networkFirstNavigation(request) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    const response = await fetch(request);
    if (!response || !response.ok) {
      throw new Error(`navigation status ${response && response.status}`);
    }
    // SPA 所有路由返回同一个 index.html，统一以 '/' 为 key 缓存
    cache.put('/', response.clone()).catch(() => undefined);
    return response;
  } catch (err) {
    const shell = (await cache.match('/')) || (await cache.match(request));
    if (shell) return shell;
    // 彻底没缓存：至少返回 HTML，不要暴露裸文本 Offline
    return new Response(
      '<!doctype html><html lang="zh"><head><meta charset="utf-8">' +
        '<title>离线 · 运动集市</title></head><body>' +
        '<h1>当前离线</h1><p>网络恢复后刷新即可。</p></body></html>',
      {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }
    );
  }
}

/** SVG 等构建产物：network-first，失败回退缓存，都没有才给空响应 */
async function networkFirstAsset(request) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone()).catch(() => undefined);
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response('', {
      status: 404,
      headers: { 'Content-Type': 'image/svg+xml' },
    });
  }
}

/** 静态资源/数据：stale-while-revalidate，离线无缓存给类型正确的空响应 */
async function staleWhileRevalidate(request, cacheName, kind) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  const fetchPromise = fetch(request)
    .then((networkResponse) => {
      if (networkResponse && networkResponse.ok) {
        cache.put(request, networkResponse.clone()).catch(() => undefined);
      }
      return networkResponse;
    })
    .catch(() => {
      if (cachedResponse) return cachedResponse;
      if (kind === 'json') {
        return new Response('[]', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('', { status: 404 });
    });

  return cachedResponse || fetchPromise;
}
