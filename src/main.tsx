import { Component, StrictMode } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { initPendingWrites } from './services/pendingWrites';
import { initLocalDb } from './services/sheetsApi';

/** Last resort: show the error and a reload button instead of an empty screen. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-lg font-semibold text-ink">Something went wrong</h1>
        <p className="max-w-md text-sm text-muted break-words">{this.state.error.message}</p>
        <button
          onClick={() => window.location.reload()}
          className="rounded-md bg-brand px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          Reload app
        </button>
      </div>
    );
  }
}

Promise.all([initLocalDb(), initPendingWrites()]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>
  );
});
