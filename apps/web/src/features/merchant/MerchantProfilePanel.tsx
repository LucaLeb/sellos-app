import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/api/httpClient';
import type {
  MerchantProfileResponse,
  TenantCategorySummary,
} from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';

interface ProfileFormState {
  name: string;
  categoryId: string;
  description: string;
  publicPhone: string;
  whatsapp: string;
  website: string;
  addressLine: string;
  city: string;
  province: string;
  logoUrl: string;
  coverUrl: string;
}

const EMPTY_FORM: ProfileFormState = {
  name: '',
  categoryId: '',
  description: '',
  publicPhone: '',
  whatsapp: '',
  website: '',
  addressLine: '',
  city: '',
  province: '',
  logoUrl: '',
  coverUrl: '',
};

function toForm(response: MerchantProfileResponse): ProfileFormState {
  return {
    name: response.tenant.name,
    categoryId: response.profile?.categoryId ?? '',
    description: response.profile?.description ?? '',
    publicPhone: response.profile?.publicPhone ?? '',
    whatsapp: response.profile?.whatsapp ?? '',
    website: response.profile?.website ?? '',
    addressLine: response.profile?.addressLine ?? '',
    city: response.profile?.city ?? '',
    province: response.profile?.province ?? '',
    logoUrl: response.profile?.logoUrl ?? '',
    coverUrl: response.profile?.coverUrl ?? '',
  };
}

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line px-3.5 py-2.5 text-sm text-ink focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

export interface MerchantProfilePanelProps {
  tenantId: string;
}

export function MerchantProfilePanel({ tenantId }: MerchantProfilePanelProps) {
  const { merchantApi } = useAuth();
  const [categories, setCategories] = useState<TenantCategorySummary[]>([]);
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMessage(null);
    Promise.all([merchantApi.listCategories(), merchantApi.getProfile(tenantId)])
      .then(([categoryList, profile]) => {
        if (!active) return;
        setCategories(categoryList);
        setForm(toForm(profile));
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : 'No pudimos cargar el perfil del comercio.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [merchantApi, tenantId]);

  function update<K extends keyof ProfileFormState>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (form.name.trim().length < 2) {
      setErrorMessage('El nombre del comercio debe tener al menos 2 caracteres.');
      return;
    }

    setSaving(true);
    try {
      const updated = await merchantApi.updateProfile(tenantId, {
        name: form.name.trim(),
        categoryId: form.categoryId || null,
        description: form.description.trim() || null,
        publicPhone: form.publicPhone.trim() || null,
        whatsapp: form.whatsapp.trim() || null,
        website: form.website.trim() || null,
        addressLine: form.addressLine.trim() || null,
        city: form.city.trim() || null,
        province: form.province.trim() || null,
        logoUrl: form.logoUrl.trim() || null,
        coverUrl: form.coverUrl.trim() || null,
      });
      setForm(toForm(updated));
      setSuccessMessage('Perfil del comercio actualizado.');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'No pudimos guardar el perfil del comercio.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink-muted">
        Cargando perfil del comercio...
      </section>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5"
    >
      <div>
        <h2 className="text-base font-bold text-ink">Perfil del comercio</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Estos datos se muestran en el directorio público cuando el comercio está activo.
          Solo propietarios y administradores pueden editarlos.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="merchant-name" className="block text-xs font-semibold text-ink">
            Nombre del comercio
          </label>
          <input
            id="merchant-name"
            type="text"
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-category" className="block text-xs font-semibold text-ink">
            Categoría
          </label>
          <select
            id="merchant-category"
            value={form.categoryId}
            onChange={(event) => update('categoryId', event.target.value)}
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
          <label htmlFor="merchant-phone" className="block text-xs font-semibold text-ink">
            Teléfono público
          </label>
          <input
            id="merchant-phone"
            type="tel"
            value={form.publicPhone}
            onChange={(event) => update('publicPhone', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-whatsapp" className="block text-xs font-semibold text-ink">
            WhatsApp
          </label>
          <input
            id="merchant-whatsapp"
            type="tel"
            value={form.whatsapp}
            onChange={(event) => update('whatsapp', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-website" className="block text-xs font-semibold text-ink">
            Sitio web
          </label>
          <input
            id="merchant-website"
            type="url"
            placeholder="https://"
            value={form.website}
            onChange={(event) => update('website', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-address" className="block text-xs font-semibold text-ink">
            Dirección
          </label>
          <input
            id="merchant-address"
            type="text"
            value={form.addressLine}
            onChange={(event) => update('addressLine', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-city" className="block text-xs font-semibold text-ink">
            Ciudad
          </label>
          <input
            id="merchant-city"
            type="text"
            value={form.city}
            onChange={(event) => update('city', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-province" className="block text-xs font-semibold text-ink">
            Provincia
          </label>
          <input
            id="merchant-province"
            type="text"
            value={form.province}
            onChange={(event) => update('province', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-logo" className="block text-xs font-semibold text-ink">
            Logo (URL)
          </label>
          <input
            id="merchant-logo"
            type="url"
            placeholder="https://"
            value={form.logoUrl}
            onChange={(event) => update('logoUrl', event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="merchant-cover" className="block text-xs font-semibold text-ink">
            Portada (URL)
          </label>
          <input
            id="merchant-cover"
            type="url"
            placeholder="https://"
            value={form.coverUrl}
            onChange={(event) => update('coverUrl', event.target.value)}
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="merchant-description" className="block text-xs font-semibold text-ink">
            Descripción
          </label>
          <textarea
            id="merchant-description"
            rows={4}
            value={form.description}
            onChange={(event) => update('description', event.target.value)}
            className={inputClass}
          />
        </div>
      </div>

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

      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
      >
        {saving ? 'Guardando...' : 'Guardar perfil'}
      </button>
    </form>
  );
}
