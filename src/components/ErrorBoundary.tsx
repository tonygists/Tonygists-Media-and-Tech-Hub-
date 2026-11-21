import React from 'react';

interface Props {
  children: React.ReactNode;
  inline?: boolean;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends (React.Component as any)<Props, State> {
  constructor(props: Props) {
    super(props);
    (this as any).state = {
      hasError: false,
      error: null
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('[Global Error Boundary Caught Exception]:', error, errorInfo);
  }

  render() {
    if ((this as any).state?.hasError) {
      const err = (this as any).state?.error;
      const isInline = (this as any).props?.inline;
      const isChunkError = err?.message && (
        err.message.includes('dynamically imported module') ||
        err.message.includes('Loading chunk') ||
        err.message.includes('Failed to fetch')
      );

      return (
        <div className={isInline ? "py-16 px-4 flex items-center justify-center w-full" : "min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6"}>
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-2xl">
            <div className="w-14 h-14 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-4 font-bold text-2xl shadow-sm">
              !
            </div>
            <h2 className="text-xl font-bold font-display text-white mb-2">
              {isInline ? "Section temporarily unavailable" : "Something went wrong"}
            </h2>
            <p className="text-slate-400 text-xs mb-6 leading-relaxed">
              {isChunkError 
                ? "A new version of TonyGists was recently published. Please reload to update." 
                : "The application encountered a temporary display issue. Please refresh or return to home."}
            </p>
            {err?.message && (
              <details className="mb-6 p-3 bg-slate-950 border border-slate-800 rounded-xl text-left text-[11px] font-mono text-slate-400 overflow-auto max-h-36">
                <summary className="text-slate-400 cursor-pointer font-sans select-none mb-1 text-[10px] uppercase tracking-wider">
                  Technical Details
                </summary>
                <div className="text-rose-400 font-semibold mb-1">{err.message}</div>
                {err.stack && <pre className="text-[10px] text-slate-500 whitespace-pre-wrap">{err.stack.slice(0, 300)}</pre>}
              </details>
            )}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={() => {
                  (this as any).setState({ hasError: false, error: null });
                  if ((this as any).props?.onReset) {
                    (this as any).props.onReset();
                  } else {
                    window.location.href = '/';
                  }
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-rose-600 hover:from-blue-700 hover:to-rose-700 text-white font-bold text-xs transition-all shadow-md cursor-pointer"
              >
                Return to Home
              </button>
              <button
                onClick={() => {
                  (this as any).setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs border border-slate-700 transition-all cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (this as any).props?.children;
  }
}




