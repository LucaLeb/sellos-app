import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type {
  ConsumerLoyaltyAccount,
  PublicMerchantListItem,
  PublicPromotion,
} from '../../shared/api/types';
import { publicApi } from '../../shared/api/publicApi';
import { useAuth } from '../../shared/auth/authContextStore';
import { HealthStatusWidget } from '../../shared/ui/HealthStatusWidget';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';

function promotionBenefit(promotion: PublicPromotion): string {
  if (promotion.type === 'PERCENTAGE') {
    return `${promotion.value ?? 0}% de descuento`;
  }
  if (promotion.type === 'FIXED_AMOUNT') {
    return `$${promotion.value ?? 0} de descuento`;
  }
  if (promotion.type === 'TWO_FOR_ONE') {
    return '2x1';
  }
  return 'Producto o servicio';
}

function uniquePromotions(promotions: PublicPromotion[]): PublicPromotion[] {
  const seen = new Set<string>();
  const result: PublicPromotion[] = [];
  for (const promotion of promotions) {
    if (seen.has(promotion.tenantId)) continue;
    seen.add(promotion.tenantId);
    result.push(promotion);
    if (result.length === 6) break;
  }
  return result;
}

function availableRewardCount(
  account: ConsumerLoyaltyAccount['account'],
  program: ConsumerLoyaltyAccount['program'],
  rewards: ConsumerLoyaltyAccount['rewards'],
): number {
  const isStamps = program.type === 'STAMPS';
  return rewards.filter((reward) =>
    isStamps
      ? account.stampsBalance >= (reward.costStamps ?? Number.POSITIVE_INFINITY)
      : account.pointsBalance >= (reward.costPoints ?? Number.POSITIVE_INFINITY),
  ).length;
}

function StampDots({
  balance,
  required,
}: {
  balance: number;
  required: number;
}) {
  const total = Math.min(Math.max(required, 1), 12);
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" aria-label={`${balance} de ${required} sellos`}>
      {Array.from({ length: total }).map((_, index) => (
        <span
          key={index}
          className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold ${
            index < balance
              ? 'border-brand-500 bg-brand-500/20 text-brand-300'
              : 'border-line bg-surface text-ink-soft'
          }`}
        >
          {index < balance ? '✓' : ''}
        </span>
      ))}
    </div>
  );
}

export function ConsumerHomePage() {
  const { isAuthenticated, isLoading, consumerApi, user } = useAuth();
  const [featured, setFeatured] = useState<PublicMerchantListItem[]>([]);
  const [promotions, setPromotions] = useState<PublicPromotion[]>([]);
  const [publicLoading, setPublicLoading] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<ConsumerLoyaltyAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading || isAuthenticated) return;

    let active = true;
    setPublicLoading(true);
    setPublicError(null);
    Promise.all([
      publicApi.listMerchants({ pageSize: 3 }),
      publicApi.listPromotions({ pageSize: 12 }),
    ])
      .then(([merchantResponse, promotionResponse]) => {
        if (!active) return;
        setFeatured(merchantResponse.items);
        setPromotions(uniquePromotions(promotionResponse.items));
      })
      .catch(() => {
        if (!active) return;
        setPublicError('No pudimos cargar las promociones. Intentá nuevamente.');
      })
      .finally(() => {
        if (active) setPublicLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, isLoading]);

  useEffect(() => {
    if (!isAuthenticated) {
      setAccounts([]);
      setAccountsError(null);
      return;
    }

    let active = true;
    setAccountsLoading(true);
    setAccountsError(null);
    consumerApi
      .listLoyaltyAccounts()
      .then((list) => {
        if (active) setAccounts(list);
      })
      .catch(() => {
        if (active) {
          setAccountsError('No pudimos cargar tus tarjetas. Intentá nuevamente.');
        }
      })
      .finally(() => {
        if (active) setAccountsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [consumerApi, isAuthenticated]);

  function handlePromotionClick(promotion: PublicPromotion) {
    if (promotion.sponsoredCampaignId) {
      void publicApi.trackAdClick(promotion.sponsoredCampaignId).catch(() => undefined);
    }
  }

  if (isLoading) {
    return (
      <ConsumerLayout>
        <section className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink-muted">
          Verificando sesión...
        </section>
      </ConsumerLayout>
    );
  }

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || 'consumidor';

  return (
    <ConsumerLayout>
      <div className="space-y-4 sm:space-y-6">
        {isAuthenticated ? (
          <>
            <section className="relative overflow-hidden rounded-2xl border border-brand-500/30 bg-gradient-to-br from-brand-700 via-brand-800 to-surface-raised p-5 text-white shadow-[0_0_45px_rgba(83,168,220,0.12)] sm:p-7">
              <div className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-brand-500/20 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-gold/10 blur-3xl" />
              <div className="relative">
                <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold">
                  Mi cuenta
                </span>
                <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                  Hola, {firstName}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                  Estas son tus tarjetas de fidelización. Mostrá tu QR en cada comercio
                  para sumar sellos y canjear beneficios.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    to="/mi-qr"
                    className="inline-flex min-h-10 items-center justify-center rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-surface transition hover:bg-gold-glow"
                  >
                    Mostrar mi QR
                  </Link>
                  <Link
                    to="/explorar"
                    className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"
                  >
                    Explorar comercios
                  </Link>
                </div>
              </div>
            </section>

            <section aria-label="Mis tarjetas de fidelización" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">Mis tarjetas</h2>
                <Link
                  to="/tarjetas"
                  className="text-xs font-semibold text-brand-500 hover:underline"
                >
                  Ver detalle completo →
                </Link>
              </div>

              {accountsLoading ? (
                <p className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink-muted">
                  Cargando tus tarjetas...
                </p>
              ) : accountsError ? (
                <p role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300">
                  {accountsError}
                </p>
              ) : accounts.length === 0 ? (
                <section className="rounded-2xl border border-line bg-surface-raised p-5 shadow-xs">
                  <h3 className="text-sm font-semibold text-ink">
                    Todavía no tenés tarjetas activas
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    Explorá el directorio y pedí en tu primer comercio que acrediten tu
                    sello. También podés mostrar tu QR para empezar.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      to="/explorar"
                      className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Explorar comercios
                    </Link>
                    <Link
                      to="/mi-qr"
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink-muted"
                    >
                      Mostrar mi QR
                    </Link>
                  </div>
                </section>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {accounts.map(({ account, program, tenant, tier, rewards }) => {
                    const isStamps = program.type === 'STAMPS';
                    const required = program.stampsRequired ?? 0;
                    const availableRewards = availableRewardCount(
                      account,
                      program,
                      rewards,
                    );

                    return (
                      <article
                        key={account.id}
                        className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs text-ink-soft">{tenant.name}</p>
                            <h3 className="truncate text-base font-bold text-ink">
                              {program.name}
                            </h3>
                          </div>
                          {tier && (
                            <StatusBadge label={`Nivel ${tier.name}`} tone="success" />
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <StatusBadge
                            label={
                              isStamps
                                ? `${account.stampsBalance} sellos`
                                : `${account.pointsBalance} puntos`
                            }
                            tone="brand"
                          />
                          {availableRewards > 0 && (
                            <StatusBadge
                              label={`${availableRewards} recompensa${availableRewards === 1 ? '' : 's'}`}
                              tone="warning"
                            />
                          )}
                        </div>

                        {isStamps ? (
                          <>
                            <StampDots
                              balance={account.stampsBalance}
                              required={required}
                            />
                            <p className="mt-2 text-xs text-ink-muted">
                              {account.stampsBalance} de {required} sellos para completar
                              la tarjeta.
                            </p>
                          </>
                        ) : (
                          <p className="mt-3 text-xs text-ink-muted">
                            Acumulás puntos por cada compra en este comercio.
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                          <Link
                            to="/mi-qr"
                            className="text-xs font-semibold text-brand-500 hover:underline"
                          >
                            Mostrar mi QR
                          </Link>
                          <Link
                            to="/tarjetas"
                            className="text-xs font-semibold text-ink-muted hover:underline"
                          >
                            Ver recompensas
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <section className="relative overflow-hidden rounded-2xl border border-brand-500/30 bg-gradient-to-br from-brand-700 via-brand-800 to-surface-raised p-5 text-white shadow-[0_0_45px_rgba(83,168,220,0.12)] sm:p-7">
              <div className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-brand-500/20 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-gold/10 blur-3xl" />
              <div className="relative">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold">
                    Directorio local
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-ink-muted">
                    Caleta Olivia, Santa Cruz
                  </span>
                </div>

                <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                  Fidelización y comercios locales en un solo lugar
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                  Descubrí comercios de Caleta Olivia, sumá sellos o puntos y canjeá
                  beneficios desde una sola cuenta. Podés explorar sin registrarte;
                  para acumular, ingresá con tu email o con Google.
                </p>

                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    to="/explorar"
                    className="inline-flex min-h-10 items-center justify-center rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-surface transition hover:bg-gold-glow"
                  >
                    Explorar directorio
                  </Link>
                  <Link
                    to="/ingresar"
                    className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"
                  >
                    Ingresar o crear cuenta
                  </Link>
                </div>
              </div>
            </section>

            <section aria-label="Promociones de comercios" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    Promociones de comercios
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Beneficios activos para usar en mostrador.
                  </p>
                </div>
                <Link
                  to="/explorar"
                  className="text-xs font-semibold text-brand-500 hover:underline"
                >
                  Ver todas →
                </Link>
              </div>

              {publicLoading ? (
                <p className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink-muted">
                  Cargando promociones...
                </p>
              ) : publicError ? (
                <p role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300">
                  {publicError}
                </p>
              ) : promotions.length === 0 ? (
                <section className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink-muted">
                  No hay promociones activas por el momento. Explorá el directorio para
                  conocer los comercios.
                </section>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {promotions.map((promotion) => (
                    <Link
                      key={promotion.id}
                      to={`/comercios/${promotion.tenantSlug}`}
                      onClick={() => handlePromotionClick(promotion)}
                      className="flex flex-col rounded-2xl border border-line bg-surface-raised p-4 shadow-xs transition hover:border-brand-500/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-brand-500">
                          {promotion.tenantName}
                        </p>
                        {promotion.sponsored && (
                          <StatusBadge label="Publicidad" tone="gold" />
                        )}
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-ink">
                        {promotion.name}
                      </h3>
                      <p className="mt-1 text-xs font-semibold text-gold">
                        {promotionBenefit(promotion)}
                      </p>
                      {promotion.description && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                          {promotion.description}
                        </p>
                      )}
                      {promotion.code && (
                        <p className="mt-2 text-[11px] text-ink-soft">
                          Código: <strong className="text-ink">{promotion.code}</strong>
                        </p>
                      )}
                      {promotion.conditions && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-ink-soft">
                          {promotion.conditions}
                        </p>
                      )}
                      <span className="mt-auto pt-3 text-xs font-semibold text-brand-500">
                        Ver comercio →
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {featured.length > 0 && (
              <section
                aria-label="Comercios destacados"
                className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink">Comercios destacados</h2>
                  <Link to="/explorar" className="text-xs font-semibold text-brand-500 hover:underline">
                    Ver todo el directorio →
                  </Link>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {featured.map((merchant) => (
                    <Link
                      key={merchant.id}
                      to={`/comercios/${merchant.slug}`}
                      onClick={() => {
                        if (merchant.sponsoredCampaignId) {
                          void publicApi
                            .trackAdClick(merchant.sponsoredCampaignId)
                            .catch(() => undefined);
                        }
                      }}
                      className="rounded-xl border border-line bg-surface p-3 transition hover:border-brand-500/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink">
                          {merchant.name}
                        </p>
                        {merchant.sponsored && <StatusBadge label="Publicidad" tone="gold" />}
                      </div>
                      <p className="mt-1 truncate text-xs text-ink-muted">
                        {merchant.category?.name ?? 'Comercio local'}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {import.meta.env.DEV && <HealthStatusWidget />}
      </div>
    </ConsumerLayout>
  );
}
