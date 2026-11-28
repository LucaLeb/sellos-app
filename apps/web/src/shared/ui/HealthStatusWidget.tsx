import { useState } from 'react';
import { ApiError } from '../api/httpClient';
import { healthApi } from '../api/healthApi';
import type { HealthLiveResponse, HealthReadyResponse } from '../api/types';
import { StatusBadge } from './StatusBadge';

interface HealthCheckState {
  checking: boolean;
  live: HealthLiveResponse | null;
  ready: { httpStatus: number; body: HealthReadyResponse } | null;
  errorMessage: string | null;
}

export function HealthStatusWidget() {
  const [state, setState] = useState<HealthCheckState>({
    checking: false,
    live: null,
    ready: null,
    errorMessage: null,
  });

  async function handleCheckHealth() {
    setState((prev) => ({ ...prev, checking: true, errorMessage: null }));

    try {
      const [live, ready] = await Promise.all([
        healthApi.getHealthLive(),
        healthApi.getHealthReady(),
      ]);
      setState({
        checking: false,
        live,
        ready,
        errorMessage: null,
      });
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'No se pudo consultar el estado de la API.';
      setState({
        checking: false,
        live: null,
        ready: null,
        errorMessage: message,
      });
    }
  }

  return (
    <section
      aria-label="Estado de conexión con la plataforma"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Estado técnico de la plataforma
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Verificación bajo demanda contra <code>/api/v1/health/live</code> y{' '}
            <code>/ready</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCheckHealth}
          disabled={state.checking}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state.checking ? 'Comprobando...' : 'Comprobar estado de la API'}
        </button>
      </div>

      {state.errorMessage && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {state.errorMessage}
        </div>
      )}

      {(state.live || state.ready) && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {state.live && (
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
              <span className="text-xs font-medium text-slate-700">API (/live)</span>
              <StatusBadge label={`Activa (${state.live.status})`} tone="success" />
            </div>
          )}
          {state.ready && (
            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
              <span className="text-xs font-medium text-slate-700">
                Base MySQL (/ready)
              </span>
              <StatusBadge
                label={
                  state.ready.body.database === 'up'
                    ? 'Conectada (up)'
                    : 'No disponible (down)'
                }
                tone={state.ready.body.database === 'up' ? 'success' : 'danger'}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
