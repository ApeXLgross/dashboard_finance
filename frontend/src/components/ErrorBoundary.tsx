import React from "react";
import { createBackup, downloadFile } from "../lib/storage";

/**
 * Last line of defence: if a view crashes, show a recovery screen instead of a blank app.
 * The backup is read straight from storage, so data can be saved even when the UI cannot render.
 */
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[Ledgerly] view crashed", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const backup = () => {
      try {
        downloadFile(`ledgerly-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(createBackup()), "application/json");
      } catch {
        /* nothing else we can do */
      }
    };
    return (
      <div className="crash glass" role="alert">
        <h1>Something went wrong</h1>
        <p>Your data is still stored on this device. Reload the app; if this keeps happening, download a backup first.</p>
        <pre>{this.state.error.message}</pre>
        <div className="sheet-actions start">
          <button className="button primary" onClick={() => window.location.reload()}>Reload</button>
          <button className="button ghost" onClick={backup}>Download backup</button>
          <button className="button ghost" onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      </div>
    );
  }
}
