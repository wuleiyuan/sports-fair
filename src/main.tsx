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

// v2.3.0: PWA Service Worker 注册
// 只在生产环境注册 (开发环境会被 HMR/cache 冲突搞炸)
// v2.4.2: 检测到新版本 SW 接管后自动刷新一次，拉最新 bundle。
//         数据编译进带 hash 的 JS，旧 SW 缓存会留住旧 HTML/bundle，
//         导致用户浏览器一直显示旧数据；bump 版本 + 自动 reload 根治。
let swNeedsReload = false;
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        // 静默注册, 失败不打扰用户
        console.log('[SW] registered, scope:', reg.scope);

        // 版本更新(非首次安装)检测到新 SW 安装完成 → 标记待刷新
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              // 旧 SW 仍控制页面 + 新 SW 已安装 = 版本更新，首次安装不会命中
              swNeedsReload = true;
            }
          });
        });
      })
      .catch((err) => {
        console.warn('[SW] registration failed:', err);
      });

    // 新 SW 接管(clients.claim)后自动刷新一次；refreshing 防止死循环
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing || !swNeedsReload) return;
      refreshing = true;
      window.location.reload();
    });
  });
}
