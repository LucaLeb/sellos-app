import { useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type { Promotion } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

const TYPE_LABELS: Record<string, string> = {
  PERCENTAGE: 'Porcentaje',
  FIXED_AMOUNT: 'Importe fijo',
  TWO_FOR_ONE: '2x1',
  PRODUCT: 'Producto/servicio',
};

export interface MerchantPromotionActionsProps {
  tenantId: string;
  customerId: string;
  branchId: string;
}

export function MerchantPromotionActions({
  tenantId,
  customerId,
  branchId,
}: MerchantPromotionActionsProps) {
  const { merchantApi } = useAuth();
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    merchantApi
      .listPromotions(tenantId)
      .then((list) => {
        if (active) {
          setPromotions(list.filter((promotion) => promotion.status === 'ACTIVE'));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  async function redeem(promotion: Promotion) {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!branchId) {
      setErrorMessage('Seleccioná una sucursal en el paso de escaneo.');
      return;
    }
    const requiresAmount =
      promotion.type === 'PERCENTAGE' || promotion.type === 'FIXED_AMOUNT';
    const parsedAmount = amount.trim() ? Number.parseFloat(amount) : undefined;
    if (requiresAmount && (!parsedAmount || parsedAmount <= 0)) {
      setErrorMessage('Ingresá el importe de la compra para canjear esta promoción.');
      return;
    }

    setBusy(true);
    try {
      const result = await merchantApi.redeemPromotion(tenantId, {
        promotionId: promotion.id,
        userId: customerId,
        branchId,
        ...(parsedAmount ? { purchaseAmount: parsedAmount } : {}),
        idempotencyKey: crypto.randomUUID(),
      });
      setSuccessMessage(
        `Promoción canjeada: ${result.promotion.name}${
          result.redemption.valueApplied !== null
            ? ` · valor aplicado ${result.redemption.valueApplied}`
            : ''
        }.`,
      );
      setAmount('');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos canjear la promoción.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (promotions.length === 0) {
    return null;
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <div>
        <h2 className="text-base font-bold text-slate-900">Promociones y cupones</h2>
        <p className="mt-1 text-xs text-slate-600">
          Aplicá una promoción vigente al cliente identificado. Cada canje queda auditado.
        </p>
      </div>

      <div className="max-w-xs">
        <label htmlFor="promo-purchase" className="block text-xs font-semibold text-slate-800">
          Importe de compra (si aplica)
        </label>
        <input
          id="promo-purchase"
          type="number"
          min={0.01}
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className={inputClass}
        />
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

      <ul className="space-y-2">
        {promotions.map((promotion) => (
          <li
            key={promotion.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
          >
            <span>
              <strong className="font-medium text-slate-800">{promotion.name}</strong>
              {' · '}
              {TYPE_LABELS[promotion.type] ?? promotion.type}
              {promotion.value !== null ? ` ${promotion.value}` : ''}
              {promotion.code ? ` · ${promotion.code}` : ''}
              {promotion.minPurchaseAmount
                ? ` · mínimo $${promotion.minPurchaseAmount}`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => void redeem(promotion)}
              disabled={busy}
              className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-50"
            >
              Canjear
            </button>
          </li>
        ))}
      </ul>

      {promotions.some((p) => p.maxPerUser === 1) && (
        <p className="text-[11px] text-slate-500">
          <StatusBadge label="Límite por consumidor aplicado" tone="neutral" />
        </p>
      )}
    </section>
  );
}
