import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Error inesperado en la aplicación.';
    const isQuotaError = raw.toLowerCase().includes('quota exceeded');
    return {
      hasError: true,
      message: raw,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-slate-900 dark:text-slate-100">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-base font-semibold">
                {this.state.isQuotaError
                  ? 'Límite diario de Firestore alcanzado'
                  : 'Ocurrió un problema de sincronización'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {this.state.isQuotaError
                  ? 'Se superó la cuota gratuita diaria de lecturas/escrituras de Firestore. La cuota se restablece al día siguiente.'
                  : 'No se pudo completar una operación con Firebase. Verifica tu sesión de Google e intenta recargar.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Recargar aplicación
          </button>
        </div>
      </div>
    );
  }
}
