import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected UI error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-hygit-bg p-6">
          <div className="max-w-md rounded-lg border border-hygit-critical/40 bg-hygit-card p-6">
            <div className="flex items-center gap-2 text-hygit-critical">
              <AlertTriangle className="h-5 w-5" />
              <h1 className="text-base font-semibold">Dashboard Render Error</h1>
            </div>
            <p className="mt-2 text-sm text-hygit-muted">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded border border-hygit-border bg-hygit-elevated px-3 py-1.5 text-xs font-medium text-hygit-text hover:border-hygit-primary/50"
            >
              Reload Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
