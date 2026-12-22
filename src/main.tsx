import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Index from './pages';
import NotFound from './pages/404';
import SportsOverview from './pages/sports-overview';
import SportDetail from './pages/sport-detail';
import ReactGA from 'react-ga4';
import {
  GOOGLE_ANALYTICS_TRACKING_ID,
  USE_GOOGLE_ANALYTICS,
} from './utils/const';
import '@/styles/index.css';
import { withOptionalGAPageTracking } from './utils/trackRoute';
import HomePage from '@/pages/total';
import HealthPage from '@/pages/health';
import HealthAssessPage from '@/pages/health-assess';
import TrainingPage from '@/pages/training';

if (USE_GOOGLE_ANALYTICS) {
  ReactGA.initialize(GOOGLE_ANALYTICS_TRACKING_ID);
}

const routes = createBrowserRouter(
  [
    {
      path: '/',
      element: withOptionalGAPageTracking(<Index />),
    },
    {
      path: 'summary',
      element: withOptionalGAPageTracking(<HomePage />),
    },
    {
      path: 'sports',
      element: withOptionalGAPageTracking(<SportsOverview />),
    },
    {
      path: 'sports/:key',
      element: withOptionalGAPageTracking(<SportDetail />),
    },
    {
      path: 'health',
      element: withOptionalGAPageTracking(<HealthPage />),
    },
    {
      path: 'health-assess',
      element: withOptionalGAPageTracking(<HealthAssessPage />),
    },
    {
      path: 'training',
      element: withOptionalGAPageTracking(<TrainingPage />),
    },
    {
      path: '*',
      element: withOptionalGAPageTracking(<NotFound />),
    },
  ],
  { basename: import.meta.env.BASE_URL }
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <RouterProvider router={routes} />
    </HelmetProvider>
  </React.StrictMode>
);

// v2.4.3: 退役 Service Worker（不再注册、不再缓存）。
// 数据 (activities.json) 编译进带 hash 的 JS bundle；旧 SW 缓存会把旧 HTML/bundle
// 锁在用户浏览器里，导致页面一直显示旧数据（停在 12-02）。
// 这里主动注销旧 SW 并清空所有 Cache Storage，之后所有访问直接走网络拿最新数据。
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() =>
        typeof caches !== 'undefined' ? caches.keys() : Promise.resolve([])
      )
      .then((keys) =>
        typeof caches !== 'undefined'
          ? Promise.all(keys.map((k) => caches.delete(k)))
          : Promise.resolve([])
      )
      .then(() => {
        // 旧 SW 曾接管过页面 → 清完刷一次，立刻换到最新 bundle
        if (hadController) window.location.reload();
      })
      .catch(() => {
        // 静默失败，不影响页面
      });
  });
}
