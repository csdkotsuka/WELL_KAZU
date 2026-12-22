import { RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { refreshPwaApp } from '../lib/pwa';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** 予期せぬ描画エラー時に真っ白画面を防ぎ、安全に最新版へ再読み込みする */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // 個人情報を含み得る詳細はログ出力しない
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 py-10 text-center">
          <div className="w-full space-y-4 rounded-3xl border border-white/80 bg-white/90 p-6 shadow-xl">
            <h1 className="text-2xl font-black text-slate-900">画面の表示を更新します</h1>
            <p className="text-base font-bold leading-relaxed text-slate-700">
              アプリが一時的に読み込めませんでした。下のボタンを押すと最新の状態に更新されます。
            </p>
            <button
              type="button"
              onClick={() => void refreshPwaApp()}
              className="flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 text-lg font-extrabold text-white"
            >
              <RefreshCw className="h-5 w-5" />
              アプリを最新版にする
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
