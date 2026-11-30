import { useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type { Subscription } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'brand'> = {
  ACTIVE: 'success',
  TRIAL: 'brand',
  PENDING: 'warning',
  PAST_DUE: 'danger',
  PAUSED: 'warning',
  CANCELLED: 'danger',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-AR');
}

export function MerchantSubscriptionPanel({ tenantId }: { tenantId: string }) {
  const { merchantApi } = useAuth();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    merchantApi
      .getSubscription(tenantId)
      .then((data) => {
        if (active) setSubscription(data);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar la suscripción.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  if (loading) {
    return (
      <p className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink-muted">
        Cargando suscripción...
      </p>
    );
  }

  if (errorMessage) {
    return (
      <p role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300">
        {errorMessage}
      </p>
    );
  }

  if (!subscription || !subscription.plan) {
    return (
      <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
        <h2 className="text-sm font-semibold text-amber-200">Sin suscripción asignada</h2>
        <p className="mt-1 text-xs leading-relaxed text-amber-200">
          La plataforma todavía no asignó un plan a este comercio. Contactá al
          superadministrador para habilitar la suscripción.
        </p>
      </section>
    );
  }

  const plan = subscription.plan;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-ink-soft">Plan contratado</p>
            <h2 className="text-lg font-bold text-ink">{plan.name}</h2>
            <p className="text-xs text-ink-muted">
              {plan.price > 0 ? `$${plan.price} ${plan.currency} · ` : 'Sin precio definido · '}
              {plan.billingPeriod}
            </p>
          </div>
          <StatusBadge
            label={subscription.status}
            tone={STATUS_TONE[subscription.status] ?? 'neutral'}
          />
        </div>

        <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-ink-soft">Inicio del período</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {formatDate(subscription.currentPeriodStart)}
            </dd>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-ink-soft">Fin del período</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {formatDate(subscription.currentPeriodEnd)}
            </dd>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-ink-soft">Proveedor de cobro</dt>
            <dd className="mt-0.5 font-medium text-ink">{subscription.provider}</dd>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-ink-soft">Fin de prueba</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {formatDate(subscription.trialEndsAt)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
        <h2 className="text-sm font-semibold text-ink">Límites del plan</h2>
        <ul className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
          <li className="rounded-xl bg-surface px-3 py-2">
            Sucursales: {plan.maxBranches ?? 'Ilimitadas'}
          </li>
          <li className="rounded-xl bg-surface px-3 py-2">
            Empleados: {plan.maxEmployees ?? 'Ilimitados'}
          </li>
          <li className="rounded-xl bg-surface px-3 py-2">
            Programas: {plan.maxPrograms ?? 'Ilimitados'}
          </li>
          <li className="rounded-xl bg-surface px-3 py-2">
            Promociones activas: {plan.maxActivePromotions ?? 'Ilimitadas'}
          </li>
          <li className="rounded-xl bg-surface px-3 py-2">
            Clientes: {plan.maxCustomers ?? 'Ilimitados'}
          </li>
        </ul>
        {subscription.notes && (
          <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-xs text-ink-muted">
            {subscription.notes}
          </p>
        )}
        <p className="mt-3 text-xs text-ink-soft">
          El pago online con Mercado Pago todavía no está habilitado; la suscripción se
          gestiona desde la plataforma.
        </p>
      </section>
    </div>
  );
}
