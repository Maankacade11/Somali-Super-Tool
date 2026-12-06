import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Language } from '../types';

interface Props {
  children: ReactNode;
  language?: Language;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Unexpected error',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const isSo = this.props.language !== 'en';
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 shadow-xs text-center">
            <h2 className="text-base font-bold text-[#0A2342] mb-2">
              {isSo ? 'Cilad Farsamo ayaa Dhacday' : 'Something went wrong'}
            </h2>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              {isSo
                ? 'Fadlan dib u cusbooneysii bogga si aad u sii wadato isticmaalka qalabka.'
                : 'Please refresh the page to continue using the toolkit.'}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1E88E5] hover:bg-[#1976D2] rounded transition-colors"
            >
              {isSo ? 'Dib u Cusbooneysii' : 'Reload Page'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
