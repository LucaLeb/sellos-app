import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import type { PublicMerchantDetail } from '../../shared/api/types';
import { publicApi } from '../../shared/api/publicApi';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const DAY_LABELS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
    .toString()
    .padStart(2, '0');
  const mins = (minutes % 60).toString().padStart(2, '0');
  return `${hours}:${mins}`;
}

export function ConsumerMerchantDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [merchant, setMerchant] = useState<PublicMerchantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    publicApi
      .getMerchant(slug)
      .then((data) => {
        if (active) setMerchant(data);
      })
      .catch(() => {
        if (active) setErrorMessage('No encontramos ese comercio.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <Link to="/explorar" className="text-xs font-semibold text-brand-700 hover:underline">
          ← Volver al directorio
        </Link>

        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Cargando comercio...
          </p>
        ) : errorMessage || !merchant ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h1 className="text-lg font-bold text-slate-900">
              {errorMessage ?? 'Comercio no encontrado'}
            </h1>
          </section>
        ) : (
          <>
            <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              {merchant.coverUrl && (
                <img
                  src={merchant.coverUrl}
                  alt=""
                  className="h-32 w-full object-cover sm:h-44"
                />
              )}
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {merchant.logoUrl && (
                      <img
                        src={merchant.logoUrl}
                        alt={`Logo de ${merchant.name}`}
                        className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                      />
                    )}
                    <div>
                      <h1 className="text-xl font-bold text-slate-900">{merchant.name}</h1>
                      <p className="text-xs text-slate-500">
                        {merchant.category?.name ?? 'Sin categoría'}
                        {merchant.city ? ` · ${merchant.city}` : ''}
                      </p>
                    </div>
                  </div>
                  {merchant.sponsored && <StatusBadge label="Publicidad" tone="warning" />}
                </div>

                {merchant.description && (
                  <p className="mt-3 text-sm text-slate-700">{merchant.description}</p>
                )}

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  {merchant.addressLine && <span>{merchant.addressLine}</span>}
                  {merchant.publicPhone && <span>Tel: {merchant.publicPhone}</span>}
                  {merchant.whatsapp && <span>WhatsApp: {merchant.whatsapp}</span>}
                  {merchant.website && (
                    <a
                      href={merchant.website}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      Sitio web
                    </a>
                  )}
                </div>
              </div>
            </header>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Sucursales ({merchant.branches.length})
              </h2>
              <div className="mt-2 space-y-3">
                {merchant.branches.map((branch) => (
                  <article key={branch.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-800">
                        {branch.name}
                        {branch.isPrimary ? ' (principal)' : ''}
                      </p>
                      {branch.phone && <span className="text-slate-500">{branch.phone}</span>}
                    </div>
                    <p className="mt-0.5 text-slate-600">
                      {branch.addressLine}
                      {branch.city ? `, ${branch.city}` : ''}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-slate-600">
                      {branch.businessHours.length === 0 ? (
                        <span>Horarios no informados</span>
                      ) : (
                        branch.businessHours.map((hour) => (
                          <span key={`${branch.id}-${hour.dayOfWeek}`}>
                            <strong className="font-medium text-slate-700">
                              {DAY_LABELS[hour.dayOfWeek] ?? hour.dayOfWeek}
                            </strong>{' '}
                            {hour.isClosed
                              ? 'Cerrado'
                              : `${minutesToTime(hour.opensAtMinutes)}–${minutesToTime(hour.closesAtMinutes)}`}
                          </span>
                        ))
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {merchant.promotions.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Promociones y cupones
                </h2>
                <ul className="mt-2 space-y-2">
                  {merchant.promotions.map((promotion) => (
                    <li key={promotion.id} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">{promotion.name}</span>
                        {promotion.sponsored && (
                          <StatusBadge label="Publicidad" tone="warning" />
                        )}
                      </div>
                      <p className="mt-0.5 text-slate-600">
                        {promotion.type === 'PERCENTAGE'
                          ? `${promotion.value}% de descuento`
                          : promotion.type === 'FIXED_AMOUNT'
                            ? `$${promotion.value} de descuento`
                            : promotion.type === 'TWO_FOR_ONE'
                              ? '2x1'
                              : 'Producto o servicio'}
                        {promotion.code ? ` · código ${promotion.code}` : ''}
                        {promotion.minPurchaseAmount
                          ? ` · mínimo $${promotion.minPurchaseAmount}`
                          : ''}
                      </p>
                      {promotion.conditions && (
                        <p className="mt-0.5 text-slate-500">{promotion.conditions}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </ConsumerLayout>
  );
}
