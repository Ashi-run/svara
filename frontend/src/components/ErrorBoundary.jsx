import React from "react";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

/**
 * The app had NO error boundary anywhere. In React, an uncaught error in
 * any child component unmounts the entire tree above it - with nothing
 * catching that, the result is exactly the symptom reported: some screens
 * go completely blank and stay blank until a hard refresh.
 *
 * This boundary is mounted once around the router-rendered page in App.jsx,
 * keyed on the current path - so navigating away from a crashed screen
 * (via Back, the bottom nav, or the "Go home" button below) remounts a
 * fresh boundary for the new screen instead of staying stuck in the error
 * state forever.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // Surfaced to the console for debugging; intentionally not sent anywhere
    // over the network (no telemetry backend exists for this project yet).
    // `label` (optional) tags which nested boundary caught it, so a report
    // like "Progress is blank" can be narrowed down to the actual section
    // that failed just by checking the browser console.
    const tag = this.props.label ? `[${this.props.label}] ` : "";
    console.error(`SVARA crashed inside a screen: ${tag}`, error, info?.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      // Compact mode: for a boundary nested around one section of a larger
      // page (e.g. one card on Progress), fail just that section instead of
      // replacing the whole screen with the full-page error state.
      if (this.props.compact) {
        return (
          <div className="analysis-card" style={{ marginBottom: 12, textAlign: "center" }}>
            <p className="exercise-sub" style={{ margin: "4px 0 8px" }}>
              {this.props.compactMessage || "This section couldn't load."}
            </p>
            <button className="recorder-btn" onClick={this.handleRetry}>
              <RotateCcw className="w-4 h-4" /> Try again
            </button>
          </div>
        );
      }
      return (
        <div className="app-shell" style={{ alignItems: "center", justifyContent: "center", textAlign: "center", gap: 12 }}>
          <AlertTriangle className="w-8 h-8" style={{ color: "#b5674a" }} />
          <h2 style={{ margin: 0 }}>Something went wrong</h2>
          <p className="exercise-sub" style={{ maxWidth: 320 }}>
            This screen hit an error and couldn't continue. Your recordings and progress are safe -
            you can try this screen again or head back home.
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
            <button className="recorder-btn" onClick={this.handleRetry}>
              <RotateCcw className="w-4 h-4" /> Try again
            </button>
            <button
              className="recorder-btn recorder-btn-primary"
              onClick={() => {
                this.handleRetry();
                if (this.props.onGoHome) this.props.onGoHome();
              }}
            >
              <Home className="w-4 h-4" /> Go home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
