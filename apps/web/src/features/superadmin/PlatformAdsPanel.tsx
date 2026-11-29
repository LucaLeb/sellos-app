import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type {
  AdCampaign,
  AdPlacement,
  TenantSubscriptionListItem,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  HOME: 'Inicio',
  EXPLORE: 'Explorar',
  PROMOTIONS: 'Promociones',
};

export function PlatformAdsPanel() {
  const { platformApi } = useAuth();
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [tenants, setTenants] = useState<TenantSubscriptionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [tenantId, setTenantId] = useState('');
  const [name, setName] = useState('');
  const [placement, setPlacement] = useState<AdPlacement>('EXPLORE');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');

  async function load() {
    const [campaignList, subscriptionList] = await Promise.all([
      platformApi.listAdCampaigns(),
      platformApi.listSubscriptions({ pageSize: 100 }),
    ]);
    setCampaigns(campaignList);
    setTenants(subscriptionList.items);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      platformApi.listAdCampaigns(),
      platformApi.listSubscriptions({ pageSize: 100 }),
    ])
      .then(([campaignList, subscriptionList]) => {
        if (!active) return;
        setCampaigns(campaignList);
        setTenants(subscriptionList.items);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar la publicidad.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [platformApi]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!tenantId || name.trim().length < 2) {
      setErrorMessage('Seleccioná un comercio e ingresá un nombre.');
      return;
    }
    setBusy(true);
    try {
      await platformApi.createAdCampaign({
        tenantId,
        name: name.trim(),
        placement,
        status: 'ACTIVE',
        ...(startsAt ? { startsAt: new Date(startsAt).toISOString() } : {}),
        ...(endsAt ? { endsAt: new Date(endsAt).toISOString() } : {}),
      });
      setSuccessMessage('Campaña creada.');
      setName('');
      setStartsAt('');
      setEndsAt('');
      await load();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos crear la campaña.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggle(campaign: AdCampaign) {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await platformApi.updateAdCampaign(campaign.id, {
        status: campaign.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });
      await load();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos actualizar la campaña.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Nueva campaña publicitaria</h2>
          <p className="mt-1 text-xs text-slate-600">
            Los espacios pagos se identifican como “Publicidad” en el directorio. La
            facturación de campañas queda pendiente de integración de pagos.
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label htmlFor="ad-tenant" className="block text-xs font-semibold text-slate-700">
              Comercio
            </label>
            <select
              id="ad-tenant"
              value={tenantId}
              onChange={(event) => setTenantId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">Seleccionar</option>
              {tenants.map((tenant) => (
                <option key={tenant.tenantId} value={tenant.tenantId}>
                  {tenant.tenantName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ad-name" className="block text-xs font-semibold text-slate-700">
              Nombre
            </label>
            <input
              id="ad-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="ad-placement" className="block text-xs font-semibold text-slate-700">
              Ubicación
            </label>
            <select
              id="ad-placement"
              value={placement}
              onChange={(event) => setPlacement(event.target.value as AdPlacement)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              {Object.entries(PLACEMENT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ad-starts" className="block text-xs font-semibold text-slate-700">
              Desde (opcional)
            </label>
            <input
              id="ad-starts"
              type="datetime-local"
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="ad-ends" className="block text-xs font-semibold text-slate-700">
              Hasta (opcional)
            </label>
            <input
              id="ad-ends"
              type="datetime-local"
              value={endsAt}
              onChange={(event) => setEndsAt(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        {errorMessage && (
          <p role="alert" className="text-xs text-rose-700">
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <p role="status" className="text-xs text-emerald-700">
            {successMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
        >
          {busy ? 'Guardando...' : 'Crear campaña'}
        </button>
      </form>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Campañas ({campaigns.length})
        </h2>
        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Cargando campañas...
          </p>
        ) : campaigns.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Sin campañas publicitarias.
          </p>
        ) : (
          campaigns.map((campaign) => (
            <article
              key={campaign.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{campaign.name}</h3>
                  <p className="text-xs text-slate-500">
                    {campaign.tenantName ?? campaign.tenantId} ·{' '}
                    {PLACEMENT_LABELS[campaign.placement]} ·{' '}
                    {campaign.startsAt
                      ? new Date(campaign.startsAt).toLocaleDateString('es-AR')
                      : 'sin inicio'}{' '}
                    →{' '}
                    {campaign.endsAt
                      ? new Date(campaign.endsAt).toLocaleDateString('es-AR')
                      : 'sin fin'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={campaign.status}
                    tone={campaign.status === 'ACTIVE' ? 'success' : 'warning'}
                  />
                  <button
                    type="button"
                    onClick={() => void toggle(campaign)}
                    disabled={busy}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {campaign.status === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </div>
              <div className="mt-2 flex gap-4 text-xs text-slate-700">
                <span>
                  Impresiones: <strong>{campaign.impressions}</strong>
                </span>
                <span>
                  Clics: <strong>{campaign.clicks}</strong>
                </span>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
