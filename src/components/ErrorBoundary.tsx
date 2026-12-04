import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || '游戏运行发生意外错误',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Game ErrorBoundary caught:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#1b2e1b] p-6 text-[#361904]">
          <div className="wood-panel max-w-md w-full rounded-3xl p-6 text-center flex flex-col gap-4">
            <h1 className="font-display text-2xl font-black text-[#991b1b]">
              弹弓卡住啦
            </h1>
            <p className="text-sm font-bold text-[#7c461f] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="wood-btn-green py-2.5 px-6 rounded-xl font-bold cursor-pointer"
            >
              重新载入游戏
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
