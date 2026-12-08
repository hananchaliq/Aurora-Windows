import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Terjadi kesalahan antarmuka.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen bg-[#06070b] text-white flex flex-col items-center justify-center p-8 text-center gap-4">
          <div className="text-lg font-extrabold">Aurora Desktop mengalami gangguan</div>
          <div className="text-xs text-white/60 max-w-md">{this.state.message}</div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-white text-[#080a10] text-xs font-bold"
          >
            Muat Ulang Aurora
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
