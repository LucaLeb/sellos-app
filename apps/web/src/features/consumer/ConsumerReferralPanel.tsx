import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type { ReferralOverview } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line px-3.5 py-2.5 text-sm text-ink focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

export function ConsumerReferralPanel() {
  const { consumerApi } = useAuth();
  const [overview, setOverview] = useState<ReferralOverview | null>(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    consumerApi
      .getReferral()
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError ? error.message : 'No pudimos cargar tus referidos.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [consumerApi]);

  async function handleApply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!code.trim()) {
      setErrorMessage('Ingresá un código de invitación.');
      return;
    }
    setBusy(true);
    try {
      await consumerApi.applyReferral(code.trim());
      setSuccessMessage('Invitación registrada. Se calificará con tu primera acreditación.');
      setCode('');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos aplicar el código.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink-muted">
        Cargando referidos...
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
      <div>
        <h2 className="text-sm font-semibold text-ink">Referidos</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Compartí tu código. La invitación se califica cuando el invitado recibe su primera
          acreditación de sellos o puntos.
        </p>
      </div>

      {overview && (
        <div className="rounded-xl bg-surface px-3.5 py-2.5">
          <p className="text-xs text-ink-soft">Tu código de invitación</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <code className="text-lg font-bold tracking-widest text-brand-500">
              {overview.code}
            </code>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(overview.code)}
              className="rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-ink-muted hover:bg-surface-hover"
            >
              Copiar
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleApply} className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1">
          <label htmlFor="referral-code" className="block text-xs font-semibold text-ink">
            Aplicar código de un amigo
          </label>
          <input
            id="referral-code"
            type="text"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {busy ? 'Aplicando...' : 'Aplicar código'}
        </button>
      </form>

      {errorMessage && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
          {successMessage}
        </div>
      )}

      <div>
        <p className="text-xs font-semibold text-ink-muted">Invitaciones</p>
        {!overview || overview.referrals.length === 0 ? (
          <p className="mt-1 text-xs text-ink-soft">Todavía no invitaste a nadie.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {overview.referrals.map((referral) => (
              <li
                key={referral.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-xs"
              >
                <span className="text-ink">{referral.inviteeName}</span>
                <StatusBadge
                  label={referral.status}
                  tone={referral.status === 'QUALIFIED' ? 'success' : 'warning'}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
