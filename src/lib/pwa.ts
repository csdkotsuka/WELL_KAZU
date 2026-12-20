const LAST_ACTIVE_KEY = 'wl_last_active_at';
// 30分以上ぶりにアプリを開いたときに自動で最新状態へ更新する
const AUTO_UPDATE_IDLE_MS = 30 * 60 * 1000;

/**
 * PWAのキャッシュ・Service Workerをクリアして最新状態のアプリとDBデータを再読み込みする。
 * 認証クッキーは保持されるため、ログイン状態を維持したまま最新化できる。
 */
export async function refreshPwaApp(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }),
      );
    }
  } catch {
    // キャッシュAPIが利用できない環境でもリロードは実行する
  }
  window.location.reload();
}

/**
 * 久しぶりにアプリを開いた際（デフォルト30分以上経過）に自動更新するリスナーを登録する。
 */
export function setupAutoPwaUpdate(idleMs: number = AUTO_UPDATE_IDLE_MS): () => void {
  const saveActive = () => {
    try {
      window.localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
    } catch {
      // localStorage 無効時は無視
    }
  };

  const checkAndRefresh = () => {
    try {
      const now = Date.now();
      const raw = window.localStorage.getItem(LAST_ACTIVE_KEY);
      const last = raw ? Number(raw) : 0;
      saveActive();
      if (last > 0 && Number.isFinite(last) && now - last >= idleMs) {
        void refreshPwaApp();
      }
    } catch {
      // 無視
    }
  };

  // 初回マウント時にチェック
  checkAndRefresh();

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      checkAndRefresh();
    } else {
      saveActive();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', saveActive);

  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', saveActive);
  };
}
