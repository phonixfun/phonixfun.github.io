import { Component, ErrorInfo, ReactNode } from "react";
export class ErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onError?: (error: Error) => void }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: Error, _info: ErrorInfo) { this.props.onError?.(error); }
    render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
