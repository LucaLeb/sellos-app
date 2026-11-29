import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type {
  LoyaltyProgram,
  MerchantCustomerLoyalty,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

export interface MerchantLoyaltyActionsProps {
  tenantId: string;
  customerId: string;
  customerName: string;
  branchId: string;
}

export function MerchantLoyaltyActions({
  tenantId,
  customerId,
  customerName,
  branchId,
}: MerchantLoyaltyActionsProps) {
  const { merchantApi } = useAuth();
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([]);
  const [customer, setCustomer] = useState<MerchantCustomerLoyalty | null>(null);
  const [programId, setProgramId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function loadCustomer() {
    const summary = await merchantApi.getCustomerLoyalty(tenantId, customerId);
    setCustomer(summary);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      merchantApi.listLoyaltyPrograms(tenantId),
      merchantApi.getCustomerLoyalty(tenantId, customerId),
    ])
      .then(([programList, summary]) => {
        if (!active) return;
        const activePrograms = programList.filter((p) => p.status === 'ACTIVE');
        setPrograms(activePrograms);
        setCustomer(summary);
        if (activePrograms[0]) setProgramId(activePrograms[0].id);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar la fidelización.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId, merchantApi, tenantId]);

  const selectedProgram = programs.find((program) => program.id === programId) ?? null;
  const selected = customer?.programs.find(
    (item) => item.program.id === programId,
  ) ?? null;
  const account = selected?.account ?? null;
  const rewards = selected?.rewards ?? [];

  async function handleEarn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!selectedProgram) {
      setErrorMessage('Seleccioná un programa.');
      return;
    }
    if (!branchId) {
      setErrorMessage('Seleccioná una sucursal en el paso de escaneo.');
      return;
    }

    setBusy(true);
    try {
      if (selectedProgram.type === 'STAMPS') {
        const qty = Number.parseInt(quantity, 10);
        if (!Number.isInteger(qty) || qty < 1) {
          setErrorMessage('Ingresá una cantidad de sellos válida.');
          return;
        }
        const result = await merchantApi.earnLoyalty(tenantId, {
          programId: selectedProgram.id,
          userId: customerId,
          branchId,
          quantity: qty,
          idempotencyKey: crypto.randomUUID(),
        });
        setSuccessMessage(
          `Acreditado. Saldo actual: ${result.account.stampsBalance} sellos${
            result.rewardAvailable ? ' · recompensa disponible' : ''
          }.`,
        );
      } else {
        const value = Number.parseFloat(amount);
        if (!Number.isFinite(value) || value <= 0) {
          setErrorMessage('Ingresá el importe de la compra.');
          return;
        }
        const result = await merchantApi.earnLoyalty(tenantId, {
          programId: selectedProgram.id,
          userId: customerId,
          branchId,
          purchaseAmount: value,
          idempotencyKey: crypto.randomUUID(),
        });
        setSuccessMessage(
          `Acreditado. Saldo actual: ${result.account.pointsBalance} puntos.`,
        );
      }
      setAmount('');
      await loadCustomer();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos acreditar la operación.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRedeem(rewardId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!selectedProgram) return;
    if (!branchId) {
      setErrorMessage('Seleccioná una sucursal en el paso de escaneo.');
      return;
    }
    setBusy(true);
    try {
      const result = await merchantApi.redeemLoyalty(tenantId, {
        programId: selectedProgram.id,
        userId: customerId,
        rewardId,
        branchId,
        idempotencyKey: crypto.randomUUID(),
      });
      setSuccessMessage(
        `Canje registrado: ${result.reward.name}. Saldo restante: ${
          selectedProgram.type === 'STAMPS'
            ? `${result.account.stampsBalance} sellos`
            : `${result.account.pointsBalance} puntos`
        }.`,
      );
      await loadCustomer();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos registrar el canje.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        Cargando programas de fidelización...
      </p>
    );
  }

  if (programs.length === 0) {
    return (
      <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
        El comercio no tiene programas de fidelización activos. Creá uno en “Programas y
        recompensas”.
      </p>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <div>
        <h2 className="text-base font-bold text-slate-900">
          Fidelización de {customerName}
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Los movimientos quedan auditados y no se editan: los errores se corrigen con
          movimientos compensatorios en una etapa posterior.
        </p>
      </div>

      <div>
        <label htmlFor="loyalty-program" className="block text-xs font-semibold text-slate-800">
          Programa
        </label>
        <select
          id="loyalty-program"
          value={programId}
          onChange={(event) => setProgramId(event.target.value)}
          className={inputClass}
        >
          {programs.map((program) => (
            <option key={program.id} value={program.id}>
              {program.name} ({program.type === 'STAMPS' ? 'sellos' : 'puntos'})
            </option>
          ))}
        </select>
      </div>

      {selectedProgram && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
          <StatusBadge
            label={
              account
                ? selectedProgram.type === 'STAMPS'
                  ? `${account.stampsBalance} sellos`
                  : `${account.pointsBalance} puntos`
                : 'Sin cuenta aún'
            }
            tone="brand"
          />
          {selectedProgram.type === 'STAMPS' && selectedProgram.stampsRequired && (
            <span>Meta: {selectedProgram.stampsRequired} sellos</span>
          )}
          {selectedProgram.type === 'POINTS' && (
            <span>
              {selectedProgram.pointsPerUnit} pts por unidad
              {selectedProgram.minPurchaseAmount
                ? ` · mínimo $${selectedProgram.minPurchaseAmount}`
                : ''}
            </span>
          )}
        </div>
      )}

      <form onSubmit={handleEarn} className="flex flex-wrap items-end gap-2">
        {selectedProgram?.type === 'STAMPS' ? (
          <div className="w-32">
            <label htmlFor="loyalty-quantity" className="block text-xs font-semibold text-slate-800">
              Sellos
            </label>
            <input
              id="loyalty-quantity"
              type="number"
              min={1}
              max={50}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className={inputClass}
            />
          </div>
        ) : (
          <div className="w-48">
            <label htmlFor="loyalty-amount" className="block text-xs font-semibold text-slate-800">
              Importe de compra
            </label>
            <input
              id="loyalty-amount"
              type="number"
              min={0.01}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className={inputClass}
            />
          </div>
        )}
        <button
          type="submit"
          disabled={busy || !branchId}
          className="rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {busy ? 'Procesando...' : 'Acreditar'}
        </button>
      </form>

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

      <div className="border-t border-slate-100 pt-3">
        <h3 className="text-xs font-semibold text-slate-700">Recompensas para canjear</h3>
        {rewards.length === 0 ? (
          <p className="mt-1 text-xs text-slate-500">
            No hay recompensas activas para este programa.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {rewards.map((reward) => {
              const cost =
                selectedProgram?.type === 'STAMPS'
                  ? reward.costStamps ?? 0
                  : reward.costPoints ?? 0;
              const balance =
                selectedProgram?.type === 'STAMPS'
                  ? account?.stampsBalance ?? 0
                  : account?.pointsBalance ?? 0;
              const hasStock = reward.stock === null || reward.stock > 0;
              const canRedeem = balance >= cost && hasStock;
              return (
                <li
                  key={reward.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <span>
                    <strong className="font-medium text-slate-800">{reward.name}</strong>
                    {' · '}
                    {cost} {selectedProgram?.type === 'STAMPS' ? 'sellos' : 'puntos'}
                    {' · '}
                    {reward.stock === null ? 'stock ilimitado' : `stock ${reward.stock}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRedeem(reward.id)}
                    disabled={busy || !canRedeem}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    Canjear
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
