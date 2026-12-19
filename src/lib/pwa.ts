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
