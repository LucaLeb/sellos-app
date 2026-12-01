import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { ApiError } from '../../shared/api/httpClient';
import type { ConsentInput } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { GoogleSignInButton } from '../../shared/ui/GoogleSignInButton';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const CONSENT_VERSION = '1.0';

type AuthTab = 'login' | 'register';

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function errorMessageFor(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return fallback;
  }
  if (error.status === 409) {
    return 'Ese email ya tiene una cuenta. Probá ingresando con tu contraseña.';
  }
  if (error.status === 401) {
    return 'El email o la contraseña no son correctos.';
  }
  if (error.status === 429) {
    return 'Demasiados intentos. Esperá unos minutos antes de reintentar.';
  }
  if (error.status === 503) {
    return 'Google no está configurado en este entorno. Usá email y contraseña.';
  }
  return error.message;
}

export function ConsumerLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    isAuthenticated,
    loginWithPassword,
    registerWithPassword,
    loginWithGoogle,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>(
    searchParams.get('mode') === 'register' ? 'register' : 'login',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [fullName, setFullName] = useState('');

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [acceptedMarketing, setAcceptedMarketing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const googleClientId = (
    import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
  )?.trim();

  function consents(): ConsentInput[] {
    return [
      { scope: 'TERMS', version: CONSENT_VERSION, granted: acceptedTerms },
      { scope: 'PRIVACY', version: CONSENT_VERSION, granted: acceptedPrivacy },
      { scope: 'MARKETING', version: CONSENT_VERSION, granted: acceptedMarketing },
    ];
  }

  function validateRegisterForm(): string | null {
    if (!isValidEmail(email.trim())) {
      return 'Ingresá un email válido.';
    }
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return 'La contraseña debe tener al menos 10 caracteres, una letra y un número.';
    }
    if (password !== passwordConfirmation) {
      return 'Las contraseñas no coinciden.';
    }
    if (!acceptedTerms || !acceptedPrivacy) {
      return 'Para crear tu cuenta debés aceptar Términos y Condiciones y la Política de Privacidad.';
    }
    return null;
  }

  function validateLoginForm(): string | null {
    if (!isValidEmail(email.trim())) {
      return 'Ingresá el email de tu cuenta.';
    }
    if (password.length === 0) {
      return 'Ingresá tu contraseña.';
    }
    return null;
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const validation = validateLoginForm();
    if (validation) {
      setErrorMessage(validation);
      return;
    }

    setSubmitting(true);
    try {
      await loginWithPassword({
        identifier: email.trim().toLowerCase(),
        password,
      });
      navigate('/', { replace: true });
    } catch (error) {
      setErrorMessage(
        errorMessageFor(error, 'No pudimos iniciar sesión. Intentá nuevamente.'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const validation = validateRegisterForm();
    if (validation) {
      setErrorMessage(validation);
      return;
    }

    setSubmitting(true);
    try {
      await registerWithPassword({
        email: email.trim().toLowerCase(),
        password,
        ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
        consents: consents(),
      });
      navigate('/', { replace: true });
    } catch (error) {
      setErrorMessage(
        errorMessageFor(
          error,
          'No pudimos crear tu cuenta. Revisá los datos e intentá nuevamente.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleCredential(credential: string) {
    setErrorMessage(null);

    if (tab === 'register' && (!acceptedTerms || !acceptedPrivacy)) {
      setErrorMessage(
        'Para crear tu cuenta con Google debés aceptar Términos y Condiciones y la Política de Privacidad.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await loginWithGoogle({
        credential,
        ...(tab === 'register' ? { consents: consents() } : {}),
      });
      navigate('/', { replace: true });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 400 &&
        tab === 'login'
      ) {
        setErrorMessage(
          'Si es tu primera vez con Google, creá tu cuenta desde la pestaña "Crear cuenta".',
        );
      } else {
        setErrorMessage(
          errorMessageFor(error, 'No pudimos validar tu cuenta de Google.'),
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-line px-3.5 py-2.5 text-sm text-ink focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none';

  return (
    <ConsumerLayout>
      <div className="mx-auto max-w-lg space-y-4">
        <header className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-ink">
              Ingresar o crear tu cuenta
            </h1>
            <StatusBadge label="Email / Google" tone="brand" />
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            Entrá con tu email y contraseña, o continuá con Google.
          </p>
        </header>

        {isAuthenticated ? (
          <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
            <h2 className="text-sm font-semibold text-emerald-200">
              Ya tenés una sesión activa
            </h2>
            <p className="mt-1 text-xs text-emerald-200">
              Podés revisar tus datos o cerrar sesión desde la pantalla de Perfil.
            </p>
            <Link
              to="/perfil"
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Ir a Mi Perfil
            </Link>
          </section>
        ) : (
          <section className="space-y-4 rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-6">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setErrorMessage(null);
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  tab === 'login'
                    ? 'bg-brand-700 text-white'
                    : 'text-ink-muted hover:bg-surface-hover'
                }`}
              >
                Ingresar
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setErrorMessage(null);
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  tab === 'register'
                    ? 'bg-brand-700 text-white'
                    : 'text-ink-muted hover:bg-surface-hover'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            {tab === 'login' ? (
              <form onSubmit={handleLogin} noValidate className="space-y-4">
                <div>
                  <label htmlFor="consumer-email" className="block text-sm font-semibold text-ink">
                    Email
                  </label>
                  <input
                    id="consumer-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="tu@email.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="consumer-password" className="block text-sm font-semibold text-ink">
                    Contraseña
                  </label>
                  <input
                    id="consumer-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Tu contraseña"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={inputClass}
                  />
                </div>

                {errorMessage && (
                  <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
                >
                  {submitting ? 'Ingresando...' : 'Entrar'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} noValidate className="space-y-4">
                <div>
                  <label htmlFor="consumer-register-name" className="block text-sm font-semibold text-ink">
                    Nombre y apellido <span className="font-normal text-ink-soft">(opcional)</span>
                  </label>
                  <input
                    id="consumer-register-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    placeholder="Ej. Sofía Martínez"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="consumer-register-email" className="block text-sm font-semibold text-ink">
                    Email
                  </label>
                  <input
                    id="consumer-register-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="tu@email.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="consumer-register-password" className="block text-sm font-semibold text-ink">
                    Contraseña
                  </label>
                  <input
                    id="consumer-register-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Mínimo 10 caracteres"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={inputClass}
                  />
                  <p className="mt-1.5 text-xs text-ink-soft">
                    Al menos 10 caracteres, una letra y un número.
                  </p>
                </div>

                <div>
                  <label htmlFor="consumer-register-password-confirmation" className="block text-sm font-semibold text-ink">
                    Repetir contraseña
                  </label>
                  <input
                    id="consumer-register-password-confirmation"
                    name="passwordConfirmation"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repetí tu contraseña"
                    value={passwordConfirmation}
                    onChange={(event) => setPasswordConfirmation(event.target.value)}
                    className={inputClass}
                  />
                </div>

                <fieldset className="space-y-3 rounded-xl border border-line bg-surface p-3.5">
                  <legend className="px-1 text-xs font-semibold text-ink-muted">
                    Consentimientos (Ley 25.326)
                  </legend>

                  <label className="flex items-start gap-2.5 text-xs text-ink-muted">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(event) => setAcceptedTerms(event.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-line text-brand-500"
                    />
                    <span>
                      Acepto los <strong>Términos y Condiciones</strong> de uso de la
                      plataforma (obligatorio).
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 text-xs text-ink-muted">
                    <input
                      type="checkbox"
                      checked={acceptedPrivacy}
                      onChange={(event) => setAcceptedPrivacy(event.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-line text-brand-500"
                    />
                    <span>
                      Acepto la <strong>Política de Privacidad</strong> y tratamiento de
                      datos (obligatorio).
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 border-t border-line pt-2.5 text-xs text-ink-muted">
                    <input
                      type="checkbox"
                      checked={acceptedMarketing}
                      onChange={(event) => setAcceptedMarketing(event.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-line text-brand-500"
                    />
                    <span>
                      Deseo recibir novedades y promociones comerciales (<strong>opcional</strong>
                      : no condiciona el uso de tus tarjetas).
                    </span>
                  </label>
                </fieldset>

                {errorMessage && (
                  <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
                >
                  {submitting ? 'Creando cuenta...' : 'Crear mi cuenta'}
                </button>
              </form>
            )}

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[11px] font-medium text-ink-soft">o</span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <GoogleSignInButton
              clientId={googleClientId}
              onCredential={(credential) => {
                void handleGoogleCredential(credential);
              }}
              disabled={submitting}
            />

            {!googleClientId && (
              <p className="text-center text-[11px] text-ink-soft">
                Google se habilita cuando configurás el Client ID en el entorno.
              </p>
            )}
          </section>
        )}
      </div>
    </ConsumerLayout>
  );
}
