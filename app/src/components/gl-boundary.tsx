import { Component, type ReactNode } from "react";

/** If GL or three.js fails on a device, show the fallback instead of crashing the screen. */
export class GLBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("3D view disabled:", error instanceof Error ? error.message : error);
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
