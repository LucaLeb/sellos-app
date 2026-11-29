import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type { TenantCategorySummary } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

export function MerchantRegistrationForm() {
  const { merchantApi, refreshProfile } = useAuth();
  const [categories, setCategories] = useState<TenantCategorySummary[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [publicPhone, setPublicPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('Caleta Olivia');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    merchantApi
      .listCategories()
      .then((list) => {
        if (active) setCategories(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [merchantApi]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage('Ingresá el nombre del comercio.');
      return;
    }

    setSubmitting(true);
    try {
      await merchantApi.registerTenant({
        name: name.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(publicPhone.trim() ? { publicPhone: publicPhone.trim() } : {}),
        ...(addressLine.trim() ? { addressLine: addressLine.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
      });
      setSuccessMessage(
        'Solicitud enviada. Tu comercio quedará visible cuando sea aprobado por la plataforma.',
      );
      setName('');
      setDescription('');
      setAddressLine('');
      await refreshProfile();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'No pudimos registrar el comercio.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div>
        <h2 className="text-base font-bold text-slate-900">Registrar mi comercio</h2>
        <p className="mt-1 text-xs text-slate-600">
          Solicitá el alta del comercio. Quedará en estado <strong>PENDING</strong> hasta
          que un superadministrador lo apruebe.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="register-name" className="block text-xs font-semibold text-slate-800">
            Nombre del comercio
          </label>
          <input
            id="register-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="register-category" className="block text-xs font-semibold text-slate-800">
            Categoría
          </label>
          <select
            id="register-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className={inputClass}
          >
            <option value="">Sin categoría</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="register-phone" className="block text-xs font-semibold text-slate-800">
            Teléfono público
          </label>
          <input
            id="register-phone"
            type="tel"
            value={publicPhone}
            onChange={(event) => setPublicPhone(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="register-address" className="block text-xs font-semibold text-slate-800">
            Dirección
          </label>
          <input
            id="register-address"
            type="text"
            value={addressLine}
            onChange={(event) => setAddressLine(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="register-city" className="block text-xs font-semibold text-slate-800">
            Ciudad
          </label>
          <input
            id="register-city"
            type="text"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-2">
          <label
            htmlFor="register-description"
            className="block text-xs font-semibold text-slate-800"
          >
            Descripción
          </label>
          <textarea
            id="register-description"
            rows={3}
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
        {submitting ? 'Enviando solicitud...' : 'Solicitar alta del comercio'}
      </button>
    </form>
  );
}
