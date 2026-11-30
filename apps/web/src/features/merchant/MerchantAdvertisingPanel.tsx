import { useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type { AdCampaign } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

export function MerchantAdvertisingPanel({ tenantId }: { tenantId: string }) {
  const { merchantApi } = useAuth();
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    merchantApi
      .listAdCampaigns(tenantId)
      .then((list) => {
        if (active) setCampaigns(list);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar las campañas publicitarias.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
        <h2 className="text-base font-bold text-ink">Publicidad contratada</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Los espacios destacados y campañas son gestionados por la plataforma. Acá ves el
          estado y las métricas de las campañas asignadas a tu comercio.
        </p>
      </section>

      {loading ? (
        <p className="rounded-2xl border border-line bg-surface-raised p-4 text-sm text-ink-muted">
          Cargando campañas...
        </p>
      ) : errorMessage ? (
        <p role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {errorMessage}
        </p>
      ) : campaigns.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface-raised p-4 text-sm text-ink-muted">
          Todavía no hay campañas publicitarias asignadas.
        </p>
      ) : (
        <section className="space-y-2">
          {campaigns.map((campaign) => (
            <article
              key={campaign.id}
              className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-ink">{campaign.name}</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Ubicación: {campaign.placement}
                    {campaign.startsAt
                      ? ` · desde ${new Date(campaign.startsAt).toLocaleDateString('es-AR')}`
                      : ''}
                    {campaign.endsAt
                      ? ` · hasta ${new Date(campaign.endsAt).toLocaleDateString('es-AR')}`
                      : ''}
                  </p>
                </div>
                <StatusBadge
                  label={campaign.status}
                  tone={campaign.status === 'ACTIVE' ? 'success' : 'warning'}
                />
              </div>
              <div className="mt-2 flex gap-4 text-xs text-ink-muted">
                <span>
                  Impresiones: <strong>{campaign.impressions}</strong>
                </span>
                <span>
                  Clics: <strong>{campaign.clicks}</strong>
                </span>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
