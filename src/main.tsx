import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { refreshPwaApp } from './lib/pwa';
import './index.css';

// デプロイ後の古いJSチャンク読み込みエラー時に自動で1回だけ最新版へ遷移
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const key = 'wl_preload_retry';
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      void refreshPwaApp();
    }
  } catch {
    void refreshPwaApp();
  }
});

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
