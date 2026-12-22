/**
 * v2.4.3 — Service Worker 退役（kill-switch）
 *
 * 背景：数据 (activities.json) 编译进带 hash 的 JS bundle。
 * 旧 SW 缓存把旧 HTML/旧 bundle 留在用户浏览器里，导致「页面一直显示旧数据（停在 12-02）」
 * 反复修不掉：controllerchange 自动刷新、bump CACHE_VERSION 都依赖「用户先走到新页面」，
 * 而旧页面本身就在缓存里，走不出来。
 *
 * 结论：不再使用 SW 缓存（本站是纯静态数据看板，不需要离线）。
 *   本版本不再提供 fetch 拦截、不再写任何 cache。
 *   activate 时：删除全部 Cache Storage → 自我注销 → 强制刷新所有受控窗口。
 * 之后的访问全部走网络，永远拿最新 HTML / bundle。
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // 1. 删掉所有旧 cache（含 v2.4.x 及更早的 static/data cache）
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (e) {
        // ignore
      }

      // 2. 强制刷新所有已打开的窗口，立刻拉最新 HTML / bundle
      try {
        const clients = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        await Promise.all(
          clients.map((c) => c.navigate(c.url).catch(() => undefined))
        );
      } catch (e) {
        // ignore
      }

      // 3. 注销自己：之后浏览器不再有 SW 拦截
      try {
        await self.registration.unregister();
      } catch (e) {
        // ignore
      }

      // 4. 接管残余（保险）
      try {
        await self.clients.claim();
      } catch (e) {
        // ignore
      }
    })()
  );
});

// 不注册 fetch 监听 —— 所有请求直接走网络（浏览器默认行为）。
