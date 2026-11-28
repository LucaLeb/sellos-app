import { useState, type FormEvent } from 'react';
import { normalizePhoneInput } from '@loyalty/shared-utils';
import { ApiError } from '../../shared/api/httpClient';
import { useAuth } from '../../shared/auth/authContextStore';

export function SuperadminLoginForm() {
  const { loginWithPassword } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedIdentifier = identifier.trim();
    const normalizedIdentifier = trimmedIdentifier.includes('@')
      ? trimmedIdentifier
      : normalizePhoneInput(trimmedIdentifier);

    if (!normalizedIdentifier || !password) {
      setErrorMessage('Ingresá tu identificador y contraseña de superadministrador.');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithPassword({
        identifier: normalizedIdentifier,
        password,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setErrorMessage('Credenciales inválidas o cuenta sin acceso.');
        } else if (error.status === 429) {
          setErrorMessage(
            'Demasiados intentos fallidos. Esperá unos minutos antes de reintentar.',
          );
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage('No pudimos validar tus credenciales.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Acceso de Superadministración
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Exclusivo para operadores habilitados con permiso global de plataforma en el
          servidor.
        </p>
      </div>

      <div>
        <label
          htmlFor="superadmin-identifier"
          className="block text-xs font-semibold text-slate-800"
        >
          Email o teléfono
        </label>
        <input
          id="superadmin-identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          placeholder="superadmin@selloskravix.com"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="superadmin-password"
          className="block text-xs font-semibold text-slate-800"
        >
          Contraseña
        </label>
        <input
          id="superadmin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
        />
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
      >
        {submitting ? 'Ingresando...' : 'Ingresar como Superadmin'}
      </button>
    </form>
  );
}
