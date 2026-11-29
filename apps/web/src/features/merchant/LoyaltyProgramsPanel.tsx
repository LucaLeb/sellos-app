import { useEffect, useState, type FormEvent } from 'react';
import type { LoyaltyProgramType } from '@loyalty/shared-types';
import { ApiError } from '../../shared/api/httpClient';
import type {
  CreateRewardInput,
  LoyaltyProgram,
  LoyaltyReward,
  LoyaltyTier,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

const TYPE_LABELS: Record<LoyaltyProgramType, string> = {
  STAMPS: 'Sellos',
  POINTS: 'Puntos',
};

interface ProgramCardProps {
  tenantId: string;
  program: LoyaltyProgram;
  onChanged: () => Promise<void>;
}

function ProgramCard({ tenantId, program, onChanged }: ProgramCardProps) {
  const { merchantApi } = useAuth();
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [tiers, setTiers] = useState<LoyaltyTier[]>([]);
  const [name, setName] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('');
  const [tierName, setTierName] = useState('');
  const [tierThreshold, setTierThreshold] = useState('');
  const [tierBenefits, setTierBenefits] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function loadRewards() {
    const list = await merchantApi.listRewards(tenantId, program.id);
    setRewards(list);
  }

  async function loadTiers() {
    const list = await merchantApi.listTiers(tenantId, program.id);
    setTiers(list);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      merchantApi.listRewards(tenantId, program.id),
      merchantApi.listTiers(tenantId, program.id),
    ])
      .then(([rewardList, tierList]) => {
        if (!active) return;
        setRewards(rewardList);
        setTiers(tierList);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [merchantApi, program.id, tenantId]);

  async function handleCreateTier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const threshold = Number.parseInt(tierThreshold, 10);
    if (!tierName.trim() || !Number.isInteger(threshold) || threshold < 0) {
      setErrorMessage('Ingresá un nombre y un umbral válido para el nivel.');
      return;
    }
    setBusy(true);
    try {
      await merchantApi.createTier(tenantId, program.id, {
        name: tierName.trim(),
        ...(program.type === 'STAMPS'
          ? { minStamps: threshold }
          : { minPoints: threshold }),
        ...(tierBenefits.trim() ? { benefits: tierBenefits.trim() } : {}),
      });
      setTierName('');
      setTierThreshold('');
      setTierBenefits('');
      await loadTiers();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos crear el nivel.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const costValue = Number.parseInt(cost, 10);
    if (!name.trim() || !Number.isInteger(costValue) || costValue <= 0) {
      setErrorMessage('Ingresá un nombre y un costo válido.');
      return;
    }
    const stockValue = stock.trim() ? Number.parseInt(stock, 10) : undefined;
    if (stockValue !== undefined && (!Number.isInteger(stockValue) || stockValue < 0)) {
      setErrorMessage('El stock debe ser un entero mayor o igual a cero.');
      return;
    }

    const payload: CreateRewardInput = {
      name: name.trim(),
      ...(program.type === 'STAMPS'
        ? { costStamps: costValue }
        : { costPoints: costValue }),
      ...(stockValue !== undefined ? { stock: stockValue } : {}),
    };

    setBusy(true);
    try {
      await merchantApi.createReward(tenantId, program.id, payload);
      setName('');
      setCost('');
      setStock('');
      await loadRewards();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos crear la recompensa.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus() {
    setBusy(true);
    setErrorMessage(null);
    try {
      await merchantApi.updateLoyaltyProgram(tenantId, program.id, {
        status: program.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });
      await onChanged();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos actualizar el programa.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{program.name}</h3>
          <p className="mt-0.5 text-xs text-slate-600">
            {TYPE_LABELS[program.type]} ·{' '}
            {program.type === 'STAMPS'
              ? `meta ${program.stampsRequired} sellos`
              : `${program.pointsPerUnit} puntos por unidad${
                  program.minPurchaseAmount ? ` · mínimo $${program.minPurchaseAmount}` : ''
                }`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            label={program.status}
            tone={program.status === 'ACTIVE' ? 'success' : 'warning'}
          />
          <button
            type="button"
            onClick={() => void toggleStatus()}
            disabled={busy}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {program.status === 'ACTIVE' ? 'Desactivar' : 'Activar'}
          </button>
        </div>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-3">
        <p className="text-xs font-semibold text-slate-700">Recompensas</p>
        {rewards.length === 0 ? (
          <p className="mt-1 text-xs text-slate-500">Sin recompensas configuradas.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {rewards.map((reward) => (
              <li
                key={reward.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
              >
                <span className="font-medium text-slate-800">{reward.name}</span>
                <span className="text-slate-600">
                  {program.type === 'STAMPS'
                    ? `${reward.costStamps} sellos`
                    : `${reward.costPoints} puntos`}
                  {' · '}
                  {reward.stock === null ? 'stock ilimitado' : `stock ${reward.stock}`}
                  {reward.status === 'INACTIVE' ? ' · inactiva' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleCreateReward} className="mt-2 flex flex-wrap items-end gap-2">
          <div className="min-w-40 flex-1">
            <label className="block text-[11px] font-semibold text-slate-600" htmlFor={`reward-name-${program.id}`}>
              Nueva recompensa
            </label>
            <input
              id={`reward-name-${program.id}`}
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="w-24">
            <label className="block text-[11px] font-semibold text-slate-600" htmlFor={`reward-cost-${program.id}`}>
              Costo
            </label>
            <input
              id={`reward-cost-${program.id}`}
              type="number"
              min={1}
              value={cost}
              onChange={(event) => setCost(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="w-24">
            <label className="block text-[11px] font-semibold text-slate-600" htmlFor={`reward-stock-${program.id}`}>
              Stock
            </label>
            <input
              id={`reward-stock-${program.id}`}
              type="number"
              min={0}
              placeholder="∞"
              value={stock}
              onChange={(event) => setStock(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
          >
            Agregar
          </button>
        </form>
        {errorMessage && <p className="mt-1.5 text-xs text-rose-700">{errorMessage}</p>}
      </div>

      <div className="mt-3 border-t border-slate-100 pt-3">
        <p className="text-xs font-semibold text-slate-700">Niveles</p>
        {tiers.length === 0 ? (
          <p className="mt-1 text-xs text-slate-500">Sin niveles configurados.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {tiers.map((tier) => (
              <li
                key={tier.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
              >
                <span className="font-medium text-slate-800">{tier.name}</span>
                <span className="text-slate-600">
                  {program.type === 'STAMPS'
                    ? `${tier.minStamps} sellos`
                    : `${tier.minPoints} puntos`}
                  {tier.benefits ? ` · ${tier.benefits}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={handleCreateTier} className="mt-2 flex flex-wrap items-end gap-2">
          <div className="min-w-32 flex-1">
            <label className="block text-[11px] font-semibold text-slate-600" htmlFor={`tier-name-${program.id}`}>
              Nuevo nivel
            </label>
            <input
              id={`tier-name-${program.id}`}
              type="text"
              value={tierName}
              onChange={(event) => setTierName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="w-24">
            <label className="block text-[11px] font-semibold text-slate-600" htmlFor={`tier-threshold-${program.id}`}>
              Umbral
            </label>
            <input
              id={`tier-threshold-${program.id}`}
              type="number"
              min={0}
              value={tierThreshold}
              onChange={(event) => setTierThreshold(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="min-w-32 flex-1">
            <label className="block text-[11px] font-semibold text-slate-600" htmlFor={`tier-benefits-${program.id}`}>
              Beneficios
            </label>
            <input
              id={`tier-benefits-${program.id}`}
              type="text"
              value={tierBenefits}
              onChange={(event) => setTierBenefits(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
          >
            Agregar nivel
          </button>
        </form>
      </div>
    </article>
  );
}

export function LoyaltyProgramsPanel({ tenantId }: { tenantId: string }) {
  const { merchantApi } = useAuth();
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<LoyaltyProgramType>('STAMPS');
  const [stampsRequired, setStampsRequired] = useState('5');
  const [pointsPerUnit, setPointsPerUnit] = useState('0.1');
  const [minPurchaseAmount, setMinPurchaseAmount] = useState('');
  const [description, setDescription] = useState('');

  async function loadPrograms() {
    const list = await merchantApi.listLoyaltyPrograms(tenantId);
    setPrograms(list);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    merchantApi
      .listLoyaltyPrograms(tenantId)
      .then((list) => {
        if (active) setPrograms(list);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar los programas.',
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
      setErrorMessage('Ingresá el nombre del programa.');
      return;
    }

    setSubmitting(true);
    try {
      await merchantApi.createLoyaltyProgram(tenantId, {
        name: name.trim(),
        type,
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(type === 'STAMPS'
          ? { stampsRequired: Number.parseInt(stampsRequired, 10) }
          : {
              pointsPerUnit: Number.parseFloat(pointsPerUnit),
              ...(minPurchaseAmount.trim()
                ? { minPurchaseAmount: Number.parseFloat(minPurchaseAmount) }
                : {}),
            }),
      });
      setSuccessMessage('Programa creado.');
      setName('');
      setDescription('');
      await loadPrograms();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos crear el programa.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Nuevo programa</h2>
          <p className="mt-1 text-xs text-slate-600">
            Configurá una tarjeta de sellos o un programa de puntos. Las recompensas se
            financian por el comercio.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="program-name" className="block text-xs font-semibold text-slate-800">
              Nombre
            </label>
            <input
              id="program-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="program-type" className="block text-xs font-semibold text-slate-800">
              Tipo
            </label>
            <select
              id="program-type"
              value={type}
              onChange={(event) => setType(event.target.value as LoyaltyProgramType)}
              className={inputClass}
            >
              <option value="STAMPS">Sellos</option>
              <option value="POINTS">Puntos</option>
            </select>
          </div>

          {type === 'STAMPS' ? (
            <div>
              <label htmlFor="program-stamps" className="block text-xs font-semibold text-slate-800">
                Sellos para completar
              </label>
              <input
                id="program-stamps"
                type="number"
                min={1}
                max={100}
                value={stampsRequired}
                onChange={(event) => setStampsRequired(event.target.value)}
                className={inputClass}
              />
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="program-rate" className="block text-xs font-semibold text-slate-800">
                  Puntos por unidad de moneda
                </label>
                <input
                  id="program-rate"
                  type="number"
                  step="0.0001"
                  min={0.0001}
                  value={pointsPerUnit}
                  onChange={(event) => setPointsPerUnit(event.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="program-min" className="block text-xs font-semibold text-slate-800">
                  Compra mínima (opcional)
                </label>
                <input
                  id="program-min"
                  type="number"
                  min={0}
                  step="0.01"
                  value={minPurchaseAmount}
                  onChange={(event) => setMinPurchaseAmount(event.target.value)}
                  className={inputClass}
                />
              </div>
            </>
          )}

          <div className="sm:col-span-2">
            <label htmlFor="program-description" className="block text-xs font-semibold text-slate-800">
              Descripción (opcional)
            </label>
            <input
              id="program-description"
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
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
          {submitting ? 'Creando...' : 'Crear programa'}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Programas ({programs.length})
        </h2>
        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Cargando programas...
          </p>
        ) : programs.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Todavía no hay programas de fidelización.
          </p>
        ) : (
          programs.map((program) => (
            <ProgramCard
              key={program.id}
              tenantId={tenantId}
              program={program}
              onChanged={loadPrograms}
            />
          ))
        )}
      </section>
    </div>
  );
}
