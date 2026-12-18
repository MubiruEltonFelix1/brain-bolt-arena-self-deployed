// Error boundary for the 3D arena Canvas.
//
// Catches WebGL / Three.js rendering errors (context loss, shader failures,
// mobile GPU limits) and degrades gracefully instead of surfacing the play
// route's generic "Lost connection" error screen.

import { Component, ErrorInfo, ReactNode } from "react";

type Props = { children: ReactNode; fallback: ReactNode };
type State = { hasError: boolean };

export class ArenaBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _errorInfo: ErrorInfo) {
    // No logging needed — the fallback UI tells the player what happened.
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}
