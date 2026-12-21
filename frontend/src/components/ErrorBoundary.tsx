import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[Trace-Twin-Coder] Uncaught UI Error:", error, errorInfo);
    this.setState({ error, errorInfo });
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message = this.state.error?.message || "Unknown runtime error";
    const stack =
      this.state.error?.stack ||
      this.state.errorInfo?.componentStack ||
      "No stack trace available.";

    return (
      <div
        style={{
          minHeight: "100vh",
          width: "100%",
          background: "#12151c",
          color: "#e2e8f0",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: "760px",
            width: "100%",
            background: "#171b24",
            border: "1px solid #3f2830",
            borderRadius: "10px",
            padding: "20px",
            boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#f87171",
                  marginBottom: "4px",
                }}
              >
                UI Runtime Error
              </div>
              <h1
                style={{
                  margin: 0,
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#f8fafc",
                }}
              >
                {message}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: "#2563eb",
                color: "#ffffff",
                border: "none",
                borderRadius: "6px",
                padding: "7px 14px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              Reload Page
            </button>
          </div>

          <pre
            className="dark-scroll"
            style={{
              margin: 0,
              padding: "12px",
              background: "#0d1017",
              border: "1px solid #262d3d",
              borderRadius: "6px",
              color: "#cbd5e1",
              fontSize: "11px",
              lineHeight: 1.5,
              overflow: "auto",
              maxHeight: "360px",
              fontFamily:
                'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {stack}
            {this.state.errorInfo?.componentStack
              ? `\n\nComponent Stack:${this.state.errorInfo.componentStack}`
              : ""}
          </pre>
        </div>
      </div>
    );
  }
}
