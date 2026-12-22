/**
 * PWAのキャッシュ・Service Workerを安全に更新して最新版のアプリを読み込む。
 * 認証クッキー・localStorage・ホーム画面アイコンは保持されるため、
 * ログインやり直しやPWA再追加なしで最新版へ切り替えられる。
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
          try {
            await reg.update();
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          } catch {
            // 個別SW更新失敗は無視
          }
        }),
      );
    }
  } catch {
    // キャッシュAPI無効環境でも遷移は続行
  }

  // キャッシュバストパラメータを付けて最新HTMLを取得（PWAアイコン・Cookieは維持）
  const url = new URL(window.location.href);
  url.searchParams.set('_v', String(Date.now()));
  window.location.replace(url.toString());
}

/**
 * 起動時・復帰時に安全に最新版の有無だけ確認する。
 * 強制リロードはiOS/Android PWAでの真っ白画面の原因になるため行わず、
 * 更新クエリパラメータ（_v）の掃除とSW更新確認のみ行う。
 */
export function setupAutoPwaUpdate(): () => void {
  // refreshPwaApp() 直後のキャッシュバスト用パラメータをアドレスバーから取り除く
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_v')) {
      url.searchParams.delete('_v');
      window.history.replaceState(null, '', url.toString());
    }
  } catch {
    // ignore
  }

  const checkServiceWorker = () => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          void reg.update().catch(() => {});
        }
      })
      .catch(() => {});
  };

  checkServiceWorker();

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      checkServiceWorker();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
