import { Component } from "react";

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("App crashed:", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-lg px-4 py-24 text-center">
        <p className="text-5xl font-extrabold text-brand-saffron">Oops</p>
        <h1 className="mt-3 text-2xl font-bold text-brand-navy">Something went wrong</h1>
        <p className="mt-2 text-slate-600">
          The page ran into a problem. Your token and data are safe. Please reload the page.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg bg-brand-navy px-5 py-2.5 font-semibold text-white hover:bg-brand-navy/90"
          >
            Reload page
          </button>
          <a href="/" className="rounded-lg border border-slate-300 px-5 py-2.5 font-medium hover:bg-slate-100">
            Go to home
          </a>
        </div>
      </div>
    );
  }
}