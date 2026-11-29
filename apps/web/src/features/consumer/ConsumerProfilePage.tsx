import { useState } from 'react';
import { Link } from 'react-router';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { ApiError } from '../../shared/api/httpClient';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { ConsumerProfileForm } from './ConsumerProfileForm';
import { ConsumerReferralPanel } from './ConsumerReferralPanel';

export function ConsumerProfilePage() {
  const { isAuthenticated, isLoading, user, memberships, logout, refreshProfile } =
    useAuth();
  const [busyAction, setBusyAction] = useState<'refresh' | 'logout' | 'logoutAll' | null>(
    null,
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleRefresh() {
    setBusyAction('refresh');
    setFeedback(null);
    try {
      await refreshProfile();
      setFeedback('Datos de sesión actualizados desde /api/v1/auth/me.');
    } catch (error) {
      setFeedback(
        error instanceof ApiError
          ? error.message
          : 'No pudimos actualizar tu perfil en este momento.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLogout(allSessions: boolean) {
    setBusyAction(allSessions ? 'logoutAll' : 'logout');
    setFeedback(null);
    try {
      await logout(allSessions);
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Mi perfil</h1>
            <StatusBadge
              label={isAuthenticated ? 'Conectado' : 'Invitado'}
              tone={isAuthenticated ? 'success' : 'neutral'}
            />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Identidad centralizada de usuario y administración de sesión activa.
          </p>
        </header>

        {isLoading ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Verificando sesión activa...
          </section>
        ) : !isAuthenticated || !user ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Todavía no iniciaste sesión
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ingresá con tu teléfono por OTP para consultar tu cuenta, tus consentimientos
              y administrar tus sesiones activas.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to="/ingresar"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800"
              >
                Ingresar con teléfono
              </Link>
              <Link
                to="/comercio"
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Acceso comercios / staff
              </Link>
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Datos de tu cuenta
                </h2>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={busyAction !== null}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  {busyAction === 'refresh' ? 'Actualizando...' : 'Actualizar sesión'}
                </button>
              </div>

              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Nombre</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {user.fullName || 'Sin especificar'}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Teléfono</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {user.phone || 'Sin registrar'}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Email</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {user.email || 'Sin registrar'}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">ID de usuario</dt>
                  <dd className="mt-0.5 truncate font-mono text-xs text-slate-700">
                    {user.id}
                  </dd>
                </div>
              </dl>

              {memberships.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Membresías en comercios
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {memberships.map((membership) => (
                      <li
                        key={membership.tenantId}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-slate-800">
                          {membership.tenantName || membership.tenantSlug}
                        </span>
                        <StatusBadge label={membership.role} tone="brand" />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {feedback && (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                >
                  {feedback}
                </p>
              )}
            </section>

            <ConsumerProfileForm />

            <ConsumerReferralPanel />

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Privacidad y cierre de sesión
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Tus consentimientos de términos, privacidad y comunicaciones comerciales
                (Ley 25.326) se registran de forma auditada en el backend.
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleLogout(false)}
                  disabled={busyAction !== null}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                >
                  {busyAction === 'logout' ? 'Cerrando...' : 'Cerrar sesión'}
                </button>
                <button
                  type="button"
                  onClick={() => handleLogout(true)}
                  disabled={busyAction !== null}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  {busyAction === 'logoutAll'
                    ? 'Revocando sesiones...'
                    : 'Cerrar en todos los dispositivos'}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </ConsumerLayout>
  );
}
