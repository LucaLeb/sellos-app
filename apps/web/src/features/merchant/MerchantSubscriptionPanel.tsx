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
      <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        Cargando suscripción...
      </p>
    );
  }

  if (errorMessage) {
    return (
      <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
        {errorMessage}
      </p>
    );
  }

  if (!subscription || !subscription.plan) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="text-sm font-semibold text-amber-900">Sin suscripción asignada</h2>
        <p className="mt-1 text-xs leading-relaxed text-amber-800">
          La plataforma todavía no asignó un plan a este comercio. Contactá al
          superadministrador para habilitar la suscripción.
        </p>
      </section>
    );
  }

  const plan = subscription.plan;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500">Plan contratado</p>
            <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
            <p className="text-xs text-slate-600">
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
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Inicio del período</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {formatDate(subscription.currentPeriodStart)}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Fin del período</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {formatDate(subscription.currentPeriodEnd)}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Proveedor de cobro</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{subscription.provider}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-slate-500">Fin de prueba</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {formatDate(subscription.trialEndsAt)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">Límites del plan</h2>
        <ul className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
          <li className="rounded-xl bg-slate-50 px-3 py-2">
            Sucursales: {plan.maxBranches ?? 'Ilimitadas'}
          </li>
          <li className="rounded-xl bg-slate-50 px-3 py-2">
            Empleados: {plan.maxEmployees ?? 'Ilimitados'}
          </li>
          <li className="rounded-xl bg-slate-50 px-3 py-2">
            Programas: {plan.maxPrograms ?? 'Ilimitados'}
          </li>
          <li className="rounded-xl bg-slate-50 px-3 py-2">
            Promociones activas: {plan.maxActivePromotions ?? 'Ilimitadas'}
          </li>
          <li className="rounded-xl bg-slate-50 px-3 py-2">
            Clientes: {plan.maxCustomers ?? 'Ilimitados'}
          </li>
        </ul>
        {subscription.notes && (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {subscription.notes}
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500">
          El pago online con Mercado Pago todavía no está habilitado; la suscripción se
          gestiona desde la plataforma.
        </p>
      </section>
    </div>
  );
}
