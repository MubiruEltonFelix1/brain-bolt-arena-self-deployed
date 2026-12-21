import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

type Props = {
  children: ReactNode;
  /** Changing this value clears a caught error (e.g. the active section key). */
  resetKey?: unknown;
};

type State = { error: Error | null };

/**
 * Catches render errors inside one Mission Control section so a broken panel
 * never takes down the whole admin page. React only supports error boundaries
 * as class components; the previous function-component version caught nothing.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[brainbolt:error] admin section crashed", error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center border border-border bg-card px-6 py-10 text-center">
        <AlertTriangle className="mb-4 size-8 text-pink-shock" />
        <h2 className="mb-2 font-display text-2xl italic uppercase">This section crashed</h2>
        <p className="mb-5 max-w-md text-sm text-foreground/60">
          {error.message || "An unexpected error occurred."} Other sections still work.
        </p>
        <button
          onClick={() => this.setState({ error: null })}
          className="bg-volt px-5 py-2.5 font-display text-base uppercase italic text-background skew-cta"
        >
          Try again
        </button>
      </div>
    );
  }
}
