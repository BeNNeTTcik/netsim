// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportError } from './monitoring';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, { componentStack: info.componentStack });
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ padding: '2rem' }}>
        <p>Symulator napotkał błąd.</p>
        <button type="button" onClick={() => location.reload()}>
          Odśwież stronę
        </button>
      </div>
    );
  }
}
