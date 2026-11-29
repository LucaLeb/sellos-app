import { useMemo, useState } from 'react';
import { AdminShellLayout, type AdminNavItem } from '../../app/layouts/AdminShellLayout';
import { ApiError } from '../../shared/api/httpClient';
import { useAuth } from '../../shared/auth/authContextStore';
import { StagePlaceholderCard } from '../../shared/ui/StagePlaceholderCard';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { LoyaltyProgramsPanel } from './LoyaltyProgramsPanel';
import { MerchantBranchesPanel } from './MerchantBranchesPanel';
import { MerchantCustomersPanel } from './MerchantCustomersPanel';
import { MerchantLoginForm } from './MerchantLoginForm';
import { MerchantProfilePanel } from './MerchantProfilePanel';
import { MerchantPromotionsPanel } from './MerchantPromotionsPanel';
import { MerchantQrScanPanel } from './MerchantQrScanPanel';
import { MerchantAdvertisingPanel } from './MerchantAdvertisingPanel';
import { MerchantRegistrationForm } from './MerchantRegistrationForm';
import { MerchantSubscriptionPanel } from './MerchantSubscriptionPanel';
import { MerchantTeamPanel } from './MerchantTeamPanel';
import { getMerchantModulesForRole, TENANT_ROLE_LABELS } from './merchantNav';

export function MerchantDashboardPage() {
  const { isAuthenticated, isLoading, user, memberships, authApi, logout } = useAuth();
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [activeSectionId, setActiveSectionId] = useState<string>('resumen');
  const [contextCheckMessage, setContextCheckMessage] = useState<string | null>(null);
  const [checkingContext, setCheckingContext] = useState(false);

  const activeMemberships = useMemo(
    () => memberships.filter((membership) => membership.status === 'ACTIVE'),
    [memberships],
  );

  const operableMemberships = useMemo(
    () =>
      activeMemberships.filter(
        (membership) =>
          membership.tenantStatus === undefined ||
          membership.tenantStatus === 'ACTIVE',
      ),
    [activeMemberships],
  );

  const activeMembership = useMemo(() => {
    if (operableMemberships.length === 0) {
      return null;
    }
    return (
      operableMemberships.find((item) => item.tenantId === selectedTenantId) ??
      operableMemberships[0] ??
      null
    );
  }, [operableMemberships, selectedTenantId]);

  const visibleModules = useMemo(
    () => (activeMembership ? getMerchantModulesForRole(activeMembership.role) : []),
    [activeMembership],
  );

  const effectiveSectionId = useMemo(() => {
    if (visibleModules.some((module) => module.id === activeSectionId)) {
      return activeSectionId;
    }
    return 'resumen';
  }, [activeSectionId, visibleModules]);

  const selectedModule = useMemo(
    () => visibleModules.find((module) => module.id === effectiveSectionId) ?? null,
    [effectiveSectionId, visibleModules],
  );

  const navItems: AdminNavItem[] = useMemo(() => {
    if (!isAuthenticated || !activeMembership) {
      return [
        {
          id: 'resumen',
          label: 'Acceso comercio',
          badge: 'Etapa 1',
          active: true,
        },
      ];
    }

    return visibleModules.map((module) => ({
      id: module.id,
      label: module.label,
      badge: module.stage,
      active: effectiveSectionId === module.id,
      onSelect: () => setActiveSectionId(module.id),
    }));
  }, [activeMembership, effectiveSectionId, isAuthenticated, visibleModules]);

  async function handleVerifyBackendContext() {
    if (!activeMembership) return;
    setCheckingContext(true);
    setContextCheckMessage(null);
    try {
      const response = await authApi.checkTenantContext(activeMembership.tenantId);
      setContextCheckMessage(
        `Contexto validado por backend: ${response.tenant.name ?? response.tenant.slug ?? response.tenant.id} (${TENANT_ROLE_LABELS[response.membership.role]}).`,
      );
    } catch (error) {
      setContextCheckMessage(
        error instanceof ApiError
          ? error.message
          : 'No pudimos validar el contexto del comercio contra el servidor.',
      );
    } finally {
      setCheckingContext(false);
    }
  }

  function renderActiveModule() {
    if (!activeMembership || !selectedModule) return null;

    switch (effectiveSectionId) {
      case 'operacion-qr':
        return <MerchantQrScanPanel tenantId={activeMembership.tenantId} />;
      case 'programas':
        return <LoyaltyProgramsPanel tenantId={activeMembership.tenantId} />;
      case 'clientes':
        return <MerchantCustomersPanel tenantId={activeMembership.tenantId} />;
      case 'promociones':
        return <MerchantPromotionsPanel tenantId={activeMembership.tenantId} />;
      case 'publicidad':
        return <MerchantAdvertisingPanel tenantId={activeMembership.tenantId} />;
      case 'suscripcion':
        return <MerchantSubscriptionPanel tenantId={activeMembership.tenantId} />;
      case 'perfil-comercio':
        return <MerchantProfilePanel tenantId={activeMembership.tenantId} />;
      case 'sucursales':
        return <MerchantBranchesPanel tenantId={activeMembership.tenantId} />;
      case 'equipo':
        return (
          <MerchantTeamPanel
            tenantId={activeMembership.tenantId}
            actorRole={activeMembership.role}
          />
        );
      case 'resumen':
        return (
          <section className="grid gap-3 sm:grid-cols-2">
            {visibleModules.map((module) => (
              <StagePlaceholderCard
                key={module.id}
                title={module.label}
                stageLabel={module.stage}
                description={module.description}
              />
            ))}
          </section>
        );
      default:
        return (
          <StagePlaceholderCard
            title={selectedModule.label}
            stageLabel={selectedModule.stage}
            description={selectedModule.description}
          />
        );
    }
  }

  return (
    <AdminShellLayout
      areaLabel="Experiencia B2B"
      title="Panel Comercio"
      subtitle="Administración de locales y equipo"
      navItems={navItems}
    >
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Panel de administración de comercios
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Los permisos y el aislamiento por comercio se comprueban siempre en el
              backend. Ocultar opciones en la interfaz no reemplaza la autorización del
              servidor.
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
            Verificando sesión del comercio...
          </section>
        ) : !isAuthenticated ? (
          <MerchantLoginForm />
        ) : memberships.length === 0 ? (
          <div className="space-y-4">
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <h2 className="text-base font-semibold text-amber-900">
                Tu cuenta no tiene comercios asignados
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                Ingresaste como {user?.phone ?? user?.email ?? 'usuario'}, pero no registrás
                membresías en ningún comercio adherido. Podés solicitar el alta de tu
                comercio o pedir a un propietario que te agregue al equipo.
              </p>
            </section>
            <MerchantRegistrationForm />
          </div>
        ) : operableMemberships.length === 0 ? (
          <section
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
          >
            <h2 className="text-base font-semibold text-amber-900">
              No tenés membresías activas para operar
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              Ingresaste como {user?.phone ?? user?.email ?? 'usuario'}, pero ninguna de tus
              membresías comerciales está habilitada para operar. Si el comercio está
              pendiente de aprobación, esperá la validación de la plataforma.
            </p>
            <ul className="mt-3 space-y-2">
              {memberships.map((membership) => (
                <li
                  key={membership.tenantId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800">
                    {membership.tenantName ?? membership.tenantSlug} —{' '}
                    {TENANT_ROLE_LABELS[membership.role]} ({membership.role})
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <StatusBadge
                      label={`Estado: ${membership.status}`}
                      tone="warning"
                    />
                    {membership.tenantStatus && (
                      <StatusBadge
                        label={`Comercio: ${membership.tenantStatus}`}
                        tone={membership.tenantStatus === 'PENDING' ? 'warning' : 'danger'}
                      />
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-amber-900">
              Si tu membresía fue suspendida o revocada, comunicate con el propietario del
              comercio o con soporte de plataforma.
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Comercio activo (desde /auth/me)</p>
                  <p className="mt-0.5 text-base font-bold text-slate-900">
                    {activeMembership?.tenantName ?? activeMembership?.tenantSlug}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeMembership && (
                    <StatusBadge
                      label={`Rol: ${TENANT_ROLE_LABELS[activeMembership.role]} (${activeMembership.role})`}
                      tone="brand"
                    />
                  )}
                  <button
                    type="button"
                    onClick={handleVerifyBackendContext}
                    disabled={checkingContext}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                  >
                    {checkingContext ? 'Verificando...' : 'Verificar contexto en API'}
                  </button>
                </div>
              </div>

              {operableMemberships.length > 1 && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <label
                    htmlFor="tenant-selector"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Cambiar comercio asignado
                  </label>
                  <select
                    id="tenant-selector"
                    value={activeMembership?.tenantId ?? ''}
                    onChange={(event) => {
                      setSelectedTenantId(event.target.value);
                      setActiveSectionId('resumen');
                      setContextCheckMessage(null);
                    }}
                    className="mt-1.5 w-full max-w-sm rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {operableMemberships.map((membership) => (
                      <option key={membership.tenantId} value={membership.tenantId}>
                        {membership.tenantName ?? membership.tenantSlug} (
                        {TENANT_ROLE_LABELS[membership.role]})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {contextCheckMessage && (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                >
                  {contextCheckMessage}
                </p>
              )}
            </section>

            {renderActiveModule()}
          </div>
        )}
      </div>
    </AdminShellLayout>
  );
}
