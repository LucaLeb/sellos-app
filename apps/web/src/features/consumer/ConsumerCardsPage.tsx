import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { ApiError } from '../../shared/api/httpClient';
import type {
  ConsumerLoyaltyAccount,
  ConsumerPromotion,
  LoyaltyTransaction,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const TRANSACTION_LABELS: Record<string, string> = {
  STAMP_EARN: 'Sello acreditado',
  POINT_EARN: 'Puntos acreditados',
  REWARD_REDEEM: 'Recompensa canjeada',
  ADJUSTMENT: 'Ajuste',
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ConsumerCardsPage() {
  const { isAuthenticated, isLoading, consumerApi } = useAuth();
  const [accounts, setAccounts] = useState<ConsumerLoyaltyAccount[]>([]);
  const [transactions, setTransactions] = useState<LoyaltyTransaction[]>([]);
  const [promotions, setPromotions] = useState<ConsumerPromotion[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setAccounts([]);
      setTransactions([]);
      setPromotions([]);
      return;
    }
    let active = true;
    setLoading(true);
    setErrorMessage(null);
    Promise.all([
      consumerApi.listLoyaltyAccounts(),
      consumerApi.listLoyaltyTransactions(),
      consumerApi.listPromotions(),
    ])
      .then(([accountList, transactionList, promotionList]) => {
        if (!active) return;
        setAccounts(accountList);
        setTransactions(transactionList);
        setPromotions(promotionList);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar tus tarjetas de fidelización.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [consumerApi, isAuthenticated]);

  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Mis tarjetas</h1>
            <StatusBadge
              label={isAuthenticated ? 'Sesión activa' : 'Requiere cuenta'}
              tone={isAuthenticated ? 'success' : 'warning'}
            />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Cada comercio administra sus propios sellos, puntos y premios de manera
            aislada. Los saldos nunca se comparten ni se mezclan entre comercios.
          </p>
        </header>

        {!isAuthenticated ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-amber-900">
              Iniciá sesión para vincular tus tarjetas
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              Podés navegar libremente sin cuenta, pero para consultar o acumular sellos
              y puntos necesitás identificarte con tu número de teléfono.
            </p>
            <Link
              to="/ingresar"
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
            >
              Ingresar con OTP
            </Link>
          </section>
        ) : isLoading || loading ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Cargando tarjetas...
          </section>
        ) : errorMessage ? (
          <section role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
            {errorMessage}
          </section>
        ) : accounts.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Todavía no tenés tarjetas activas
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Visitá un comercio adherido y mostrá tu QR para que el personal acredite tu
              primer sello o puntos.
            </p>
            <Link
              to="/mi-qr"
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
            >
              Mostrar mi QR
            </Link>
          </section>
        ) : (
          <div className="space-y-3">
            {accounts.map(({ account, program, tenant, rewards, tier, nextTier, tierProgress }) => {
              const isStamps = program.type === 'STAMPS';
              const required = program.stampsRequired ?? 0;
              const progress =
                isStamps && required > 0
                  ? Math.min(100, Math.round((account.stampsBalance / required) * 100))
                  : 0;

              return (
                <article
                  key={account.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500">{tenant.name}</p>
                      <h2 className="text-base font-bold text-slate-900">{program.name}</h2>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {isStamps ? 'Tarjeta por sellos' : 'Programa por puntos'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {tier && <StatusBadge label={`Nivel ${tier.name}`} tone="success" />}
                      <StatusBadge
                        label={isStamps ? `${account.stampsBalance} sellos` : `${account.pointsBalance} puntos`}
                        tone="brand"
                      />
                    </div>
                  </div>

                  {nextTier && tierProgress !== null && (
                    <p className="mt-2 text-xs text-slate-600">
                      Progreso a {nextTier.name}: {tierProgress}%
                    </p>
                  )}

                  {isStamps && required > 0 && (
                    <div className="mt-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-brand-600"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {account.stampsBalance} de {required} sellos para completar la tarjeta.
                      </p>
                    </div>
                  )}

                  {rewards.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <p className="text-xs font-semibold text-slate-700">
                        Recompensas del comercio
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {rewards.map((reward) => {
                          const available = isStamps
                            ? account.stampsBalance >= (reward.costStamps ?? Number.POSITIVE_INFINITY)
                            : account.pointsBalance >= (reward.costPoints ?? Number.POSITIVE_INFINITY);
                          return (
                            <li
                              key={reward.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                            >
                              <span className="font-medium text-slate-800">{reward.name}</span>
                              <span className={available ? 'text-emerald-700' : 'text-slate-500'}>
                                {isStamps
                                  ? `${reward.costStamps} sellos`
                                  : `${reward.costPoints} puntos`}
                                {available ? ' · disponible' : ' · faltan puntos/sellos'}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  <Link
                    to="/mi-qr"
                    className="mt-3 inline-block text-xs font-semibold text-brand-700 hover:underline"
                  >
                    Mostrar mi QR para acreditar →
                  </Link>
                </article>
              );
            })}
          </div>
        )}

        {isAuthenticated && !loading && promotions.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">Promociones y cupones</h2>
            <p className="mt-1 text-xs text-slate-600">
              Mostrá tu QR en el comercio y pedí que apliquen la promoción.
            </p>
            <ul className="mt-2 space-y-2">
              {promotions.slice(0, 20).map((promotion) => (
                <li key={promotion.id} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {promotion.name} · {promotion.tenantName}
                    </span>
                    {promotion.code && <StatusBadge label={`Código ${promotion.code}`} tone="brand" />}
                  </div>
                  <p className="mt-0.5 text-slate-600">
                    {promotion.type === 'PERCENTAGE'
                      ? `${promotion.value}% de descuento`
                      : promotion.type === 'FIXED_AMOUNT'
                        ? `$${promotion.value} de descuento`
                        : promotion.type === 'TWO_FOR_ONE'
                          ? '2x1'
                          : 'Producto o servicio'}
                    {promotion.minPurchaseAmount
                      ? ` · compra mínima $${promotion.minPurchaseAmount}`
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

        {isAuthenticated && !loading && transactions.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">Historial reciente</h2>
            <ul className="mt-2 divide-y divide-slate-100">
              {transactions.slice(0, 20).map((transaction) => (
                <li key={transaction.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                  <div>
                    <p className="font-medium text-slate-800">
                      {TRANSACTION_LABELS[transaction.type] ?? transaction.type}
                      {transaction.programName ? ` · ${transaction.programName}` : ''}
                    </p>
                    <p className="text-slate-500">{formatDate(transaction.createdAt)}</p>
                  </div>
                  <span className="font-semibold text-slate-700">
                    {transaction.stampsDelta !== 0 &&
                      `${transaction.stampsDelta > 0 ? '+' : ''}${transaction.stampsDelta} sellos`}
                    {transaction.pointsDelta !== 0 &&
                      `${transaction.pointsDelta > 0 ? '+' : ''}${transaction.pointsDelta} puntos`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </ConsumerLayout>
  );
}
