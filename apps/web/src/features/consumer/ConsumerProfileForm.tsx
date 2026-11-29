import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type { ConsumerProfileResponse } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

interface ProfileFormState {
  fullName: string;
  displayName: string;
  birthDate: string;
  city: string;
}

const EMPTY_FORM: ProfileFormState = {
  fullName: '',
  displayName: '',
  birthDate: '',
  city: '',
};

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

function toForm(response: ConsumerProfileResponse): ProfileFormState {
  return {
    fullName: response.user.fullName ?? '',
    displayName: response.profile?.displayName ?? '',
    birthDate: response.profile?.birthDate ?? '',
    city: response.profile?.city ?? '',
  };
}

export function ConsumerProfileForm() {
  const { consumerApi, refreshProfile } = useAuth();
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    consumerApi
      .getProfile()
      .then((response) => {
        if (!active) return;
        setForm(toForm(response));
        setPhoneVerified(response.user.phoneVerified);
        setPhone(response.user.phone);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar tu perfil de consumidor.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [consumerApi]);

  function update<K extends keyof ProfileFormState>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (form.fullName.trim() && form.fullName.trim().length < 2) {
      setErrorMessage('El nombre debe tener al menos 2 caracteres.');
      return;
    }

    setSaving(true);
    try {
      const updated = await consumerApi.updateProfile({
        fullName: form.fullName.trim(),
        displayName: form.displayName.trim(),
        city: form.city.trim(),
        ...(form.birthDate ? { birthDate: form.birthDate } : {}),
      });
      setForm(toForm(updated));
      setPhoneVerified(updated.user.phoneVerified);
      setSuccessMessage('Perfil actualizado.');
      await refreshProfile();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos guardar tu perfil.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        Cargando perfil de consumidor...
      </section>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Datos de consumidor</h2>
          <p className="mt-1 text-xs text-slate-600">
            Estos datos son privados y no se comparten con otros comercios.
          </p>
        </div>
        <StatusBadge
          label={phoneVerified ? 'Teléfono verificado' : 'Teléfono sin verificar'}
          tone={phoneVerified ? 'success' : 'warning'}
        />
      </div>

      {phone && (
        <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          Teléfono de la cuenta: <strong>{phone}</strong>
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="consumer-fullname" className="block text-xs font-semibold text-slate-800">
            Nombre y apellido
          </label>
          <input
            id="consumer-fullname"
            type="text"
            value={form.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="consumer-displayname" className="block text-xs font-semibold text-slate-800">
            Nombre para mostrar
          </label>
          <input
            id="consumer-displayname"
            type="text"
            value={form.displayName}
            onChange={(event) => update('displayName', event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="consumer-birthdate" className="block text-xs font-semibold text-slate-800">
            Fecha de nacimiento
          </label>
          <input
            id="consumer-birthdate"
            type="date"
            value={form.birthDate}
            onChange={(event) => update('birthDate', event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="consumer-city" className="block text-xs font-semibold text-slate-800">
            Ciudad
          </label>
          <input
            id="consumer-city"
            type="text"
            value={form.city}
            onChange={(event) => update('city', event.target.value)}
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
        disabled={saving}
        className="inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
      >
        {saving ? 'Guardando...' : 'Guardar datos'}
      </button>
    </form>
  );
}
