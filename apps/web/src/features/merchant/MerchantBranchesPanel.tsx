import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type {
  BusinessHourInput,
  TenantBranch,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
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

interface DayHours {
  isClosed: boolean;
  opens: string;
  closes: string;
}

interface BranchFormState {
  name: string;
  addressLine: string;
  city: string;
  province: string;
  phone: string;
  isPrimary: boolean;
  hours: DayHours[];
}

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

function defaultHours(): DayHours[] {
  return Array.from({ length: 7 }, () => ({
    isClosed: true,
    opens: '09:00',
    closes: '18:00',
  }));
}

function emptyForm(): BranchFormState {
  return {
    name: '',
    addressLine: '',
    city: '',
    province: '',
    phone: '',
    isPrimary: false,
    hours: defaultHours(),
  };
}

function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
    .toString()
    .padStart(2, '0');
  const mins = (minutes % 60).toString().padStart(2, '0');
  return `${hours}:${mins}`;
}

function timeToMinutes(value: string, fallback: number): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return fallback;
  const hours = Number.parseInt(match[1] ?? '0', 10);
  const mins = Number.parseInt(match[2] ?? '0', 10);
  if (hours > 23 || mins > 59) return fallback;
  return hours * 60 + mins;
}

function toHours(branch: TenantBranch): DayHours[] {
  const hours = defaultHours();
  for (const entry of branch.businessHours) {
    if (entry.dayOfWeek >= 0 && entry.dayOfWeek < 7) {
      hours[entry.dayOfWeek] = {
        isClosed: entry.isClosed,
        opens: minutesToTime(entry.opensAtMinutes),
        closes: minutesToTime(entry.closesAtMinutes),
      };
    }
  }
  return hours;
}

export interface MerchantBranchesPanelProps {
  tenantId: string;
}

export function MerchantBranchesPanel({ tenantId }: MerchantBranchesPanelProps) {
  const { merchantApi } = useAuth();
  const [branches, setBranches] = useState<TenantBranch[]>([]);
  const [form, setForm] = useState<BranchFormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function loadBranches() {
    const list = await merchantApi.listBranches(tenantId);
    setBranches(list);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    merchantApi
      .listBranches(tenantId)
      .then((list) => {
        if (active) setBranches(list);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar las sucursales.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  function update<K extends keyof BranchFormState>(key: K, value: BranchFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateHour(index: number, patch: Partial<DayHours>) {
    setForm((current) => ({
      ...current,
      hours: current.hours.map((hour, idx) =>
        idx === index ? { ...hour, ...patch } : hour,
      ),
    }));
  }

  function buildHoursPayload(): BusinessHourInput[] | null {
    const payload: BusinessHourInput[] = [];
    for (let day = 0; day < 7; day += 1) {
      const hour = form.hours[day];
      if (!hour) continue;
      if (hour.isClosed) {
        payload.push({
          dayOfWeek: day,
          opensAtMinutes: 0,
          closesAtMinutes: 0,
          isClosed: true,
        });
        continue;
      }
      const opens = timeToMinutes(hour.opens, 540);
      const closes = timeToMinutes(hour.closes, 1080);
      if (opens >= closes) {
        setErrorMessage(
          `${DAY_LABELS[day]}: la apertura debe ser menor que el cierre.`,
        );
        return null;
      }
      payload.push({
        dayOfWeek: day,
        opensAtMinutes: opens,
        closesAtMinutes: closes,
        isClosed: false,
      });
    }
    return payload;
  }

  function startEdit(branch: TenantBranch) {
    setEditingId(branch.id);
    setSuccessMessage(null);
    setErrorMessage(null);
    setForm({
      name: branch.name,
      addressLine: branch.addressLine,
      city: branch.city ?? '',
      province: branch.province ?? '',
      phone: branch.phone ?? '',
      isPrimary: branch.isPrimary,
      hours: toHours(branch),
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm());
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (form.name.trim().length < 2) {
      setErrorMessage('El nombre de la sucursal debe tener al menos 2 caracteres.');
      return;
    }
    if (form.addressLine.trim().length < 3) {
      setErrorMessage('La dirección de la sucursal es obligatoria.');
      return;
    }

    const businessHours = buildHoursPayload();
    if (!businessHours) return;

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        addressLine: form.addressLine.trim(),
        city: form.city.trim() || undefined,
        province: form.province.trim() || undefined,
        phone: form.phone.trim() || undefined,
        isPrimary: form.isPrimary,
        businessHours,
      };
      if (editingId) {
        await merchantApi.updateBranch(tenantId, editingId, payload);
        setSuccessMessage('Sucursal actualizada.');
      } else {
        await merchantApi.createBranch(tenantId, payload);
        setSuccessMessage('Sucursal creada.');
      }
      resetForm();
      await loadBranches();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'No pudimos guardar la sucursal.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMakePrimary(branchId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await merchantApi.updateBranch(tenantId, branchId, { isPrimary: true });
      await loadBranches();
      setSuccessMessage('Sucursal marcada como principal.');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos actualizar la sucursal.',
      );
    }
  }

  async function handleDeactivate(branchId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await merchantApi.deactivateBranch(tenantId, branchId);
      await loadBranches();
      if (editingId === branchId) resetForm();
      setSuccessMessage('Sucursal desactivada.');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos desactivar la sucursal.',
      );
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {editingId ? 'Editar sucursal' : 'Nueva sucursal'}
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Cada sucursal puede tener su propio domicilio y horarios de atención.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="branch-name" className="block text-xs font-semibold text-slate-800">
              Nombre
            </label>
            <input
              id="branch-name"
              type="text"
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="branch-address" className="block text-xs font-semibold text-slate-800">
              Dirección
            </label>
            <input
              id="branch-address"
              type="text"
              value={form.addressLine}
              onChange={(event) => update('addressLine', event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="branch-city" className="block text-xs font-semibold text-slate-800">
              Ciudad
            </label>
            <input
              id="branch-city"
              type="text"
              value={form.city}
              onChange={(event) => update('city', event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="branch-province" className="block text-xs font-semibold text-slate-800">
              Provincia
            </label>
            <input
              id="branch-province"
              type="text"
              value={form.province}
              onChange={(event) => update('province', event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="branch-phone" className="block text-xs font-semibold text-slate-800">
              Teléfono
            </label>
            <input
              id="branch-phone"
              type="tel"
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              className={inputClass}
            />
          </div>
          <label className="flex items-center gap-2 self-end text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.isPrimary}
              onChange={(event) => update('isPrimary', event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-700"
            />
            Sucursal principal
          </label>
        </div>

        <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <legend className="px-1 text-xs font-semibold text-slate-700">
            Horarios de atención
          </legend>
          <div className="mt-2 space-y-2">
            {form.hours.map((hour, index) => (
              <div key={DAY_LABELS[index]} className="flex flex-wrap items-center gap-2 text-xs">
                <span className="w-20 font-medium text-slate-700">{DAY_LABELS[index]}</span>
                <label className="flex items-center gap-1.5 text-slate-600">
                  <input
                    type="checkbox"
                    checked={hour.isClosed}
                    onChange={(event) => updateHour(index, { isClosed: event.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-brand-700"
                  />
                  Cerrado
                </label>
                <input
                  type="time"
                  aria-label={`Apertura ${DAY_LABELS[index]}`}
                  value={hour.opens}
                  disabled={hour.isClosed}
                  onChange={(event) => updateHour(index, { opens: event.target.value })}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs disabled:opacity-50"
                />
                <span className="text-slate-400">a</span>
                <input
                  type="time"
                  aria-label={`Cierre ${DAY_LABELS[index]}`}
                  value={hour.closes}
                  disabled={hour.isClosed}
                  onChange={(event) => updateHour(index, { closes: event.target.value })}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs disabled:opacity-50"
                />
              </div>
            ))}
          </div>
        </fieldset>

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

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
          >
            {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Crear sucursal'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Cancelar edición
            </button>
          )}
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Sucursales ({branches.length})
        </h2>
        {loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Cargando sucursales...
          </p>
        ) : branches.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            Todavía no hay sucursales cargadas.
          </p>
        ) : (
          branches.map((branch) => (
            <article
              key={branch.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{branch.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {branch.addressLine}
                    {branch.city ? `, ${branch.city}` : ''}
                    {branch.phone ? ` · ${branch.phone}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {branch.isPrimary && <StatusBadge label="Principal" tone="brand" />}
                  <StatusBadge
                    label={branch.status}
                    tone={branch.status === 'ACTIVE' ? 'success' : 'warning'}
                  />
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                {branch.businessHours.length === 0 ? (
                  <span>Sin horarios cargados</span>
                ) : (
                  branch.businessHours.map((hour) => (
                    <span key={hour.id}>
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

              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => startEdit(branch)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Editar
                </button>
                {!branch.isPrimary && branch.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void handleMakePrimary(branch.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Marcar principal
                  </button>
                )}
                {branch.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void handleDeactivate(branch.id)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    Desactivar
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
