import { Component } from "react";
import type { ReactNode } from "react";

/** Keeps one broken component from blanking the whole page. Logs nothing sensitive. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("Flux UI error:", error instanceof Error ? error.message : "unknown"); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-powder/20 bg-midnight/60 p-8 text-center" role="alert">
        <p className="font-display text-xl font-semibold">Something went wrong</p>
        <p className="mt-2 text-sm text-powder/80">The transfer screen hit an error. Nothing was stored. Reload the page to start again.</p>
        <button className="mt-5 rounded-full bg-snow px-6 py-3 font-semibold text-midnight" onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}
