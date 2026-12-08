import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[CampusPulse ErrorBoundary]', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="min-h-screen flex items-center justify-center p-lg bg-light-surface text-light-on-surface font-body">
        <div className="max-w-md w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-xl shadow-lg flex flex-col items-center text-center gap-md">
          <div className="w-12 h-12 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center">
            <span className="material-symbols-outlined text-[28px]">error_outline</span>
          </div>
          <h1 className="font-headline text-headline-sm font-bold m-0">
            Something went wrong
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant m-0">
            {this.state.errorMessage}
          </p>
          <div className="flex items-center gap-sm pt-sm">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer"
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.href = '/';
              }}
              className="px-md py-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md font-semibold cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </main>
    );
  }
}

export default ErrorBoundary;
