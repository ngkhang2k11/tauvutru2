import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App error boundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex h-full w-full items-center justify-center bg-[#060a12] p-4 text-slate-100">
        <div className="hud-surface w-full max-w-md space-y-3 rounded-xl border border-rose-500/40 p-5 text-center">
          <h2 className="font-display text-lg font-bold text-rose-300">Tàu K-8 gặp sự cố tạm thời</h2>
          <p className="text-xs text-slate-300">
            Ứng dụng vừa gặp lỗi khi đồng bộ hoặc hiển thị. Bạn có thể tải lại trang để tiếp tục.
          </p>
          <p className="max-h-24 overflow-y-auto rounded-lg bg-[#0b1320] p-2 font-mono text-[10px] text-slate-400 break-all">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[42px] w-full rounded-lg bg-[#38bdf8] px-4 py-2 text-sm font-bold text-[#051320] hover:bg-[#7dd3fc]"
          >
            Tải lại ứng dụng
          </button>
        </div>
      </div>
    );
  }
}
