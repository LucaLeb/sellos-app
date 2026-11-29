import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type {
  Plan,
  TenantSubscriptionListItem,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const SUBSCRIPTION_STATUSES = [
  'TRIAL',
  'PENDING',
  'ACTIVE',
  'PAST_DUE',
  'PAUSED',
  'CANCELLED',
];

function SubscriptionRow({
  item,
  plans,
  onSaved,
}: {
  item: TenantSubscriptionListItem;
  plans: Plan[];
  onSaved: () => Promise<void>;
}) {
  const { platformApi } = useAuth();
  const [planId, setPlanId] = useState(item.subscription?.planId ?? '');
  const [status, setStatus] = useState(item.subscription?.status ?? 'ACTIVE');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function save() {
    if (!planId) {
      setErrorMessage('Seleccioná un plan.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await platformApi.upsertSubscription(item.tenantId, {
        planId,
        status,
        ...(status === 'ACTIVE'
          ? {
              currentPeriodStart: new Date().toISOString(),
              currentPeriodEnd: new Date(
                Date.now() + 30 * 86_400_000,
              ).toISOString(),
            }
          : {}),
      });
      await onSaved();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos guardar la suscripción.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{item.tenantName}</h3>
          <p className="text-xs text-slate-500">
            /{item.tenantSlug} · comercio {item.tenantStatus}
          </p>
        </div>
        <StatusBadge
          label={item.subscription?.status ?? 'SIN SUSCRIPCIÓN'}
          tone={
            item.subscription?.status === 'ACTIVE'
              ? 'success'
              : item.subscription
                ? 'warning'
                : 'neutral'
          }
        />
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="min-w-40">
          <label className="block text-xs font-semibold text-slate-700" htmlFor={`plan-${item.tenantId}`}>
            Plan
          </label>
          <select
            id={`plan-${item.tenantId}`}
            value={planId}
            onChange={(event) => setPlanId(event.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">Seleccionar</option>
            {plans
              .filter((plan) => plan.isActive)
              .map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))}
          </select>
        </div>
        <div className="min-w-32">
          <label className="block text-xs font-semibold text-slate-700" htmlFor={`status-${item.tenantId}`}>
            Estado
          </label>
          <select
            id={`status-${item.tenantId}`}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          >
            {SUBSCRIPTION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          {busy ? 'Guardando...' : 'Guardar'}
        </button>
        {item.subscription?.plan && (
          <span className="text-xs text-slate-500">
            Plan actual: {item.subscription.plan.name}
          </span>
        )}
      </div>
      {errorMessage && <p className="mt-1.5 text-xs text-rose-700">{errorMessage}</p>}
    </article>
  );
}

export function PlatformBillingPanel() {
  const { platformApi } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [items, setItems] = useState<TenantSubscriptionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('0');
  const [maxBranches, setMaxBranches] = useState('');
  const [maxEmployees, setMaxEmployees] = useState('');
  const [maxPrograms, setMaxPrograms] = useState('');
  const [maxPromotions, setMaxPromotions] = useState('');
  const [maxCustomers, setMaxCustomers] = useState('');

  async function load() {
    const [planList, subscriptionList] = await Promise.all([
      platformApi.listPlans(),
      platformApi.listSubscriptions({ pageSize: 50 }),
    ]);
    setPlans(planList);
    setItems(subscriptionList.items);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      platformApi.listPlans(),
      platformApi.listSubscriptions({ pageSize: 50 }),
    ])
      .then(([planList, subscriptionList]) => {
        if (!active) return;
        setPlans(planList);
        setItems(subscriptionList.items);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar planes.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [platformApi]);

  async function handleCreatePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!code.trim() || name.trim().length < 2) {
      setErrorMessage('Ingresá código y nombre del plan.');
      return;
    }
    setCreating(true);
    try {
      await platformApi.createPlan({
        code: code.trim().toLowerCase(),
        name: name.trim(),
        price: Number.parseFloat(price) || 0,
        maxBranches: maxBranches ? Number.parseInt(maxBranches, 10) : undefined,
        maxEmployees: maxEmployees ? Number.parseInt(maxEmployees, 10) : undefined,
        maxPrograms: maxPrograms ? Number.parseInt(maxPrograms, 10) : undefined,
        maxActivePromotions: maxPromotions
          ? Number.parseInt(maxPromotions, 10)
          : undefined,
        maxCustomers: maxCustomers ? Number.parseInt(maxCustomers, 10) : undefined,
      });
      setSuccessMessage('Plan creado.');
      setCode('');
      setName('');
      setPrice('0');
      setMaxBranches('');
      setMaxEmployees('');
      setMaxPrograms('');
      setMaxPromotions('');
      setMaxCustomers('');
      await load();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos crear el plan.',
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="text-base font-bold text-slate-900">Planes de suscripción</h2>
        <p className="mt-1 text-xs text-slate-600">
          Precios ilustrativos pendientes de validación comercial. Los límites vacíos
          significan ilimitado.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {plans.map((plan) => (
            <div key={plan.id} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <p className="font-semibold text-slate-800">
                {plan.name} ({plan.code})
              </p>
              <p className="text-slate-600">
                ${plan.price} {plan.currency} · sucursales {plan.maxBranches ?? '∞'} ·
                empleados {plan.maxEmployees ?? '∞'} · programas {plan.maxPrograms ?? '∞'} ·
                promos {plan.maxActivePromotions ?? '∞'}
              </p>
            </div>
          ))}
        </div>

        <form onSubmit={handleCreatePlan} className="mt-4 grid gap-2 sm:grid-cols-3">
          <div>
            <label htmlFor="plan-code" className="block text-[11px] font-semibold text-slate-600">
              Código
            </label>
            <input
              id="plan-code"
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="plan-name" className="block text-[11px] font-semibold text-slate-600">
              Nombre
            </label>
            <input
              id="plan-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="plan-price" className="block text-[11px] font-semibold text-slate-600">
              Precio
            </label>
            <input
              id="plan-price"
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="plan-branches" className="block text-[11px] font-semibold text-slate-600">
              Máx. sucursales
            </label>
            <input
              id="plan-branches"
              type="number"
              min={0}
              value={maxBranches}
              onChange={(event) => setMaxBranches(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="plan-employees" className="block text-[11px] font-semibold text-slate-600">
              Máx. empleados
            </label>
            <input
              id="plan-employees"
              type="number"
              min={0}
              value={maxEmployees}
              onChange={(event) => setMaxEmployees(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="plan-programs" className="block text-[11px] font-semibold text-slate-600">
              Máx. programas
            </label>
            <input
              id="plan-programs"
              type="number"
              min={0}
              value={maxPrograms}
              onChange={(event) => setMaxPrograms(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="plan-promos" className="block text-[11px] font-semibold text-slate-600">
              Máx. promos activas
            </label>
            <input
              id="plan-promos"
              type="number"
              min={0}
              value={maxPromotions}
              onChange={(event) => setMaxPromotions(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="plan-customers" className="block text-[11px] font-semibold text-slate-600">
              Máx. clientes
            </label>
            <input
              id="plan-customers"
              type="number"
              min={0}
              value={maxCustomers}
              onChange={(event) => setMaxCustomers(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
            >
              {creating ? 'Creando...' : 'Crear plan'}
            </button>
          </div>
        </form>

        {errorMessage && (
          <p role="alert" className="mt-2 text-xs text-rose-700">
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <p role="status" className="mt-2 text-xs text-emerald-700">
            {successMessage}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">Suscripciones por comercio</h2>
        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Cargando suscripciones...
          </p>
        ) : (
          items.map((item) => (
            <SubscriptionRow key={item.tenantId} item={item} plans={plans} onSaved={load} />
          ))
        )}
      </section>
    </div>
  );
}
