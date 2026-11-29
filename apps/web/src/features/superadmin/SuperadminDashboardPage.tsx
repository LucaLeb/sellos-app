import { useMemo, useState } from 'react';
import { AdminShellLayout, type AdminNavItem } from '../../app/layouts/AdminShellLayout';
import { ApiError } from '../../shared/api/httpClient';
import { useAuth } from '../../shared/auth/authContextStore';
import { StagePlaceholderCard } from '../../shared/ui/StagePlaceholderCard';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { PlatformAdsPanel } from './PlatformAdsPanel';
import { PlatformBillingPanel } from './PlatformBillingPanel';
import { PlatformTenantsPanel } from './PlatformTenantsPanel';
import { SuperadminLoginForm } from './SuperadminLoginForm';

const GOVERNANCE_MODULES = [
  {
    id: 'comercios',
    label: 'Comercios y estados',
    stage: 'Etapa 2',
    description: 'Aprobación, activación, suspensión y verificación de locales adheridos.',
  },
  {
    id: 'planes',
    label: 'Planes y suscripciones',
    stage: 'Etapa 7',
    description: 'Planes, límites, asignación y estado de suscripciones por comercio.',
  },
  {
    id: 'publicidad',
    label: 'Espacios publicitarios',
    stage: 'Etapa 7',
    description: 'Campañas locales identificadas como publicidad con métricas de impresiones y clics.',
  },
  {
    id: 'auditoria',
    label: 'Auditoría y moderación',
    stage: 'Etapa 2–7',
    description: 'Registro inmutable de eventos críticos, moderación de contenido y parámetros.',
  },
] as const;

export function SuperadminDashboardPage() {
  const { isAuthenticated, isLoading, user, authApi, logout } = useAuth();
  const [activeId, setActiveId] = useState<string>('comercios');
  const [checkResult, setCheckResult] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const isPlatformAdmin = Boolean(user?.isPlatformAdmin);

  const navItems: AdminNavItem[] = useMemo(() => {
    if (!isAuthenticated || !isPlatformAdmin) {
      return [
        {
          id: 'acceso',
          label: 'Gobernanza global',
          badge: 'Etapa 1',
          active: true,
        },
      ];
    }

    return GOVERNANCE_MODULES.map((mod) => ({
      id: mod.id,
      label: mod.label,
      badge: mod.stage,
      active: activeId === mod.id,
      onSelect: () => setActiveId(mod.id),
    }));
  }, [activeId, isAuthenticated, isPlatformAdmin]);

  async function handleVerifyPlatformGuard() {
    setChecking(true);
    setCheckResult(null);
    try {
      await authApi.checkPlatformAdmin();
      setCheckResult('Permiso de Superadministración verificado por el backend.');
    } catch (error) {
      setCheckResult(
        error instanceof ApiError
          ? error.message
          : 'No pudimos verificar el permiso global en el servidor.',
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <AdminShellLayout
      areaLabel="Gobernanza SaaS"
      title="Panel Superadmin"
      subtitle="Control global de plataforma"
      navItems={navItems}
    >
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Superadministración de plataforma
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Toda operación administrativa se valida en backend mediante{' '}
              <code>PlatformAdminGuard</code> y consulta en base de datos.
            </p>
          </div>

          {isAuthenticated && (
            <button
              type="button"
              onClick={() => void logout(false)}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              Cerrar sesión
            </button>
          )}
        </header>

        {isLoading ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Verificando permisos de plataforma...
          </section>
        ) : !isAuthenticated ? (
          <SuperadminLoginForm />
        ) : !isPlatformAdmin ? (
          <section
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-rose-900">
                Acceso denegado (403)
              </h2>
              <StatusBadge label="Sin rol global" tone="danger" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-rose-800">
              La cuenta autenticada ({user?.email ?? user?.phone ?? user?.id}) no posee
              privilegios de Superadministrador de plataforma.
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Operador autenticado</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {user?.fullName ?? user?.email ?? user?.phone}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label="Platform Admin" tone="success" />
                  <button
                    type="button"
                    onClick={handleVerifyPlatformGuard}
                    disabled={checking}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                  >
                    {checking ? 'Verificando...' : 'Verificar guard en API'}
                  </button>
                </div>
              </div>

              {checkResult && (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                >
                  {checkResult}
                </p>
              )}
            </section>

            {activeId === 'comercios' && <PlatformTenantsPanel />}
            {activeId === 'planes' && <PlatformBillingPanel />}
            {activeId === 'publicidad' && <PlatformAdsPanel />}

            <section className="grid gap-3 sm:grid-cols-2">
              {GOVERNANCE_MODULES.map((module) => (
                <StagePlaceholderCard
                  key={module.id}
                  title={module.label}
                  stageLabel={module.stage}
                  description={module.description}
                />
              ))}
            </section>
          </div>
        )}
      </div>
    </AdminShellLayout>
  );
}
