import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type {
  CreatePromotionInput,
  Promotion,
  PromotionRedemption,
  PromotionType,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

const TYPE_LABELS: Record<PromotionType, string> = {
  PERCENTAGE: 'Porcentaje',
  FIXED_AMOUNT: 'Importe fijo',
  TWO_FOR_ONE: '2x1',
  PRODUCT: 'Producto/servicio',
};

export function MerchantPromotionsPanel({ tenantId }: { tenantId: string }) {
  const { merchantApi } = useAuth();
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [redemptions, setRedemptions] = useState<PromotionRedemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<PromotionType>('PERCENTAGE');
  const [code, setCode] = useState('');
  const [value, setValue] = useState('10');
  const [minPurchase, setMinPurchase] = useState('');
  const [maxTotal, setMaxTotal] = useState('');
  const [maxPerUser, setMaxPerUser] = useState('1');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [conditions, setConditions] = useState('');

  async function load() {
    const [promotionList, redemptionList] = await Promise.all([
      merchantApi.listPromotions(tenantId),
      merchantApi.listPromotionRedemptions(tenantId),
    ]);
    setPromotions(promotionList);
    setRedemptions(redemptionList);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      merchantApi.listPromotions(tenantId),
      merchantApi.listPromotionRedemptions(tenantId),
    ])
      .then(([promotionList, redemptionList]) => {
        if (!active) return;
        setPromotions(promotionList);
        setRedemptions(redemptionList);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar las promociones.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (name.trim().length < 2) {
      setErrorMessage('Ingresá el nombre de la promoción.');
      return;
    }
    if ((type === 'PERCENTAGE' || type === 'FIXED_AMOUNT') && !value) {
      setErrorMessage('Ingresá el valor de la promoción.');
      return;
    }

    const payload: CreatePromotionInput = {
      name: name.trim(),
      type,
      maxPerUser: Number.parseInt(maxPerUser, 10) || 1,
      ...(code.trim() ? { code: code.trim().toUpperCase() } : {}),
      ...(type === 'PERCENTAGE' || type === 'FIXED_AMOUNT'
        ? { value: Number.parseFloat(value) }
        : {}),
      ...(minPurchase.trim() ? { minPurchaseAmount: Number.parseFloat(minPurchase) } : {}),
      ...(maxTotal.trim() ? { maxTotalRedemptions: Number.parseInt(maxTotal, 10) } : {}),
      ...(startsAt ? { startsAt: new Date(startsAt).toISOString() } : {}),
      ...(endsAt ? { endsAt: new Date(endsAt).toISOString() } : {}),
      ...(conditions.trim() ? { conditions: conditions.trim() } : {}),
    };

    setBusy(true);
    try {
      await merchantApi.createPromotion(tenantId, payload);
      setSuccessMessage('Promoción creada.');
      setName('');
      setCode('');
      setConditions('');
      await load();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos crear la promoción.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggle(promotion: Promotion) {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await merchantApi.updatePromotion(tenantId, promotion.id, {
        status: promotion.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });
      await load();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos actualizar la promoción.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Nueva promoción o cupón</h2>
          <p className="mt-1 text-xs text-slate-600">
            Las promociones se canjean en mostrador sobre un consumidor identificado.
            Podés usar un código para cupones.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="promo-name" className="block text-xs font-semibold text-slate-800">
              Nombre
            </label>
            <input
              id="promo-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="promo-type" className="block text-xs font-semibold text-slate-800">
              Tipo
            </label>
            <select
              id="promo-type"
              value={type}
              onChange={(event) => setType(event.target.value as PromotionType)}
              className={inputClass}
            >
              {Object.entries(TYPE_LABELS).map(([typeValue, label]) => (
                <option key={typeValue} value={typeValue}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="promo-code" className="block text-xs font-semibold text-slate-800">
              Código (opcional)
            </label>
            <input
              id="promo-code"
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={inputClass}
            />
          </div>
          {(type === 'PERCENTAGE' || type === 'FIXED_AMOUNT') && (
            <div>
              <label htmlFor="promo-value" className="block text-xs font-semibold text-slate-800">
                {type === 'PERCENTAGE' ? 'Porcentaje' : 'Importe fijo'}
              </label>
              <input
                id="promo-value"
                type="number"
                min={0.01}
                step="0.01"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className={inputClass}
              />
            </div>
          )}
          <div>
            <label htmlFor="promo-min" className="block text-xs font-semibold text-slate-800">
              Compra mínima (opcional)
            </label>
            <input
              id="promo-min"
              type="number"
              min={0}
              step="0.01"
              value={minPurchase}
              onChange={(event) => setMinPurchase(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="promo-max-total" className="block text-xs font-semibold text-slate-800">
              Máximo total (opcional)
            </label>
            <input
              id="promo-max-total"
              type="number"
              min={1}
              value={maxTotal}
              onChange={(event) => setMaxTotal(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="promo-max-user" className="block text-xs font-semibold text-slate-800">
              Máximo por consumidor
            </label>
            <input
              id="promo-max-user"
              type="number"
              min={1}
              value={maxPerUser}
              onChange={(event) => setMaxPerUser(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="promo-starts" className="block text-xs font-semibold text-slate-800">
              Desde (opcional)
            </label>
            <input
              id="promo-starts"
              type="datetime-local"
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="promo-ends" className="block text-xs font-semibold text-slate-800">
              Hasta (opcional)
            </label>
            <input
              id="promo-ends"
              type="datetime-local"
              value={endsAt}
              onChange={(event) => setEndsAt(event.target.value)}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="promo-conditions" className="block text-xs font-semibold text-slate-800">
              Condiciones visibles (opcional)
            </label>
            <input
              id="promo-conditions"
              type="text"
              value={conditions}
              onChange={(event) => setConditions(event.target.value)}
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
          disabled={busy}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
        >
          {busy ? 'Guardando...' : 'Crear promoción'}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Promociones ({promotions.length})
        </h2>
        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Cargando promociones...
          </p>
        ) : promotions.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Todavía no hay promociones.
          </p>
        ) : (
          promotions.map((promotion) => (
            <article
              key={promotion.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{promotion.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {TYPE_LABELS[promotion.type]}
                    {promotion.value !== null ? ` · ${promotion.value}` : ''}
                    {promotion.code ? ` · código ${promotion.code}` : ''}
                    {promotion.maxPerUser ? ` · máx. ${promotion.maxPerUser}/persona` : ''}
                    {promotion.maxTotalRedemptions
                      ? ` · máx. ${promotion.maxTotalRedemptions} total`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={promotion.status}
                    tone={promotion.status === 'ACTIVE' ? 'success' : 'warning'}
                  />
                  <button
                    type="button"
                    onClick={() => void toggle(promotion)}
                    disabled={busy}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {promotion.status === 'ACTIVE' ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </div>
              {promotion.conditions && (
                <p className="mt-2 text-xs text-slate-500">{promotion.conditions}</p>
              )}
            </article>
          ))
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Últimos canjes ({redemptions.length})
        </h2>
        {redemptions.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Sin canjes registrados.
          </p>
        ) : (
          redemptions.slice(0, 20).map((redemption) => (
            <div
              key={redemption.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-xs"
            >
              <span className="font-medium text-slate-800">
                {redemption.promotionName ?? 'Promoción'} · {redemption.customerName ?? 'Consumidor'}
              </span>
              <span className="text-slate-500">
                {redemption.valueApplied !== null ? `Valor ${redemption.valueApplied} · ` : ''}
                {new Date(redemption.createdAt).toLocaleString('es-AR')}
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
