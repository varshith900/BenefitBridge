import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../lib/utils';

interface ErrorBoundaryProps {
  children: ReactNode;
  fullScreen?: boolean;
  fallbackTitle?: string;
  fallbackMessage?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary] Unhandled UI error:', error, errorInfo.componentStack);
    } else {
      console.error(`[ErrorBoundary] ${error.name}: ${error.message}`);
    }
  }

  private handleTryAgain = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const {
      fullScreen = false,
      fallbackTitle = 'Something went wrong',
      fallbackMessage = 'An unexpected display error occurred. Your saved data is safe—try recovering this view or reloading the page.',
    } = this.props;

    return (
      <div
        role="alert"
        className={cn(
          'w-full flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 font-sans',
          fullScreen ? 'min-h-screen' : 'min-h-[60vh] rounded-3xl'
        )}
      >
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-none p-8 text-center space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white font-heading">
              {fallbackTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {fallbackMessage}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Button
              type="button"
              onClick={this.handleTryAgain}
              className="flex-1 gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Try Again
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={this.handleReload}
              className="flex-1 gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Page
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
