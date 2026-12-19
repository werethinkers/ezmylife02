import { Component, type ReactNode } from "react";

/**
 * Keeps one vendored 21st.dev piece from taking the whole page down: if it throws while drawing,
 * the fallback (or nothing) shows instead and the rest of the app keeps working.
 */
export class Safe extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    if (import.meta.env.DEV) console.warn("21st piece failed", e);
  }
  render() {
    return this.state.failed ? this.props.fallback ?? null : this.props.children;
  }
}
export default Safe;
