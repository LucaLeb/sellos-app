import { useEffect, useState, type FormEvent } from 'react';
import type { TenantStatus } from '@loyalty/shared-types';
import { ApiError } from '../../shared/api/httpClient';
import type {
  PlatformTenantListItem,
  TenantCategorySummary,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

const STATUS_TONE: Record<TenantStatus, 'success' | 'warning' | 'danger'> = {
  ACTIVE: 'success',
  PENDING: 'warning',
  SUSPENDED: 'danger',
};

export function PlatformTenantsPanel() {
  const { platformApi, merchantApi } = useAuth();
  const [tenants, setTenants] = useState<PlatformTenantListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<TenantCategorySummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<TenantStatus | ''>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  async function loadTenants() {
    const response = await platformApi.listTenants({
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
      pageSize: 50,
    });
    setTenants(response.items);
    setTotal(response.total);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    platformApi
      .listTenants({ pageSize: 50 })
      .then((response) => {
        if (!active) return;
        setTenants(response.items);
        setTotal(response.total);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar los comercios.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    merchantApi
      .listCategories()
      .then((list) => {
        if (active) setCategories(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [merchantApi, platformApi]);

  async function handleFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setLoading(true);
    try {
      await loadTenants();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos filtrar los comercios.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage('Ingresá el nombre del comercio.');
      return;
    }
    if (ownerEmail.trim() && ownerPassword && ownerPassword.length < 8) {
      setErrorMessage('La contraseña del propietario debe tener al menos 8 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      await platformApi.createTenant({
        name: name.trim(),
        status: 'ACTIVE',
        ...(slug.trim() ? { slug: slug.trim() } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(ownerEmail.trim() ? { ownerEmail: ownerEmail.trim() } : {}),
        ...(ownerFullName.trim() ? { ownerFullName: ownerFullName.trim() } : {}),
        ...(ownerPassword ? { ownerPassword } : {}),
      });
      setSuccessMessage('Comercio creado correctamente.');
      setName('');
      setSlug('');
      setCategoryId('');
      setOwnerEmail('');
      setOwnerFullName('');
      setOwnerPassword('');
      await loadTenants();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos crear el comercio.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatus(tenant: PlatformTenantListItem, status: TenantStatus) {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await platformApi.updateTenantStatus(tenant.id, { status });
      await loadTenants();
      setSuccessMessage(
        `Comercio ${tenant.name} actualizado a ${status}.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'No pudimos actualizar el estado del comercio.',
      );
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreate}
        noValidate
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Nuevo comercio</h2>
          <p className="mt-1 text-xs text-slate-600">
            Alta directa desde plataforma. Si indicás un email de propietario que no existe,
            definí su contraseña inicial.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="tenant-name" className="block text-xs font-semibold text-slate-800">
              Nombre
            </label>
            <input
              id="tenant-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="tenant-slug" className="block text-xs font-semibold text-slate-800">
              Slug (opcional)
            </label>
            <input
              id="tenant-slug"
              type="text"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="tenant-category" className="block text-xs font-semibold text-slate-800">
              Categoría
            </label>
            <select
              id="tenant-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className={inputClass}
            >
              <option value="">Sin categoría</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tenant-owner-email" className="block text-xs font-semibold text-slate-800">
              Email del propietario
            </label>
            <input
              id="tenant-owner-email"
              type="email"
              value={ownerEmail}
              onChange={(event) => setOwnerEmail(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="tenant-owner-name" className="block text-xs font-semibold text-slate-800">
              Nombre del propietario
            </label>
            <input
              id="tenant-owner-name"
              type="text"
              value={ownerFullName}
              onChange={(event) => setOwnerFullName(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="tenant-owner-password" className="block text-xs font-semibold text-slate-800">
              Contraseña inicial
            </label>
            <input
              id="tenant-owner-password"
              type="password"
              autoComplete="new-password"
              value={ownerPassword}
              onChange={(event) => setOwnerPassword(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {errorMessage && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {errorMessage}
          </div>
        )}
        {successMessage && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
            {successMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
        >
          {submitting ? 'Creando...' : 'Crear comercio'}
        </button>
      </form>

      <form
        onSubmit={handleFilter}
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div>
          <label htmlFor="tenant-search" className="block text-xs font-semibold text-slate-800">
            Buscar
          </label>
          <input
            id="tenant-search"
            type="text"
            placeholder="Nombre o slug"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="tenant-status-filter" className="block text-xs font-semibold text-slate-800">
            Estado
          </label>
          <select
            id="tenant-status-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as TenantStatus | '')}
            className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Todos</option>
            <option value="PENDING">PENDING</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
          </select>
        </div>
        <button
          type="submit"
          className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          Filtrar
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Comercios ({total})
        </h2>
        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Cargando comercios...
          </p>
        ) : tenants.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            No hay comercios que coincidan con el filtro.
          </p>
        ) : (
          tenants.map((tenant) => (
            <article
              key={tenant.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-900">{tenant.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    /{tenant.slug}
                    {tenant.category ? ` · ${tenant.category.name}` : ''} ·{' '}
                    {tenant.counts.members} miembros · {tenant.counts.branches} sucursales
                  </p>
                </div>
                <StatusBadge label={tenant.status} tone={STATUS_TONE[tenant.status]} />
              </div>

              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                {tenant.status !== 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void handleStatus(tenant, 'ACTIVE')}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    Aprobar / Activar
                  </button>
                )}
                {tenant.status !== 'SUSPENDED' && (
                  <button
                    type="button"
                    onClick={() => void handleStatus(tenant, 'SUSPENDED')}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    Suspender
                  </button>
                )}
                {tenant.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void handleStatus(tenant, 'PENDING')}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Marcar pendiente
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
