import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { normalizePhoneInput } from '@loyalty/shared-utils';
import { isValidE164Phone } from '@loyalty/validation';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { ApiError } from '../../shared/api/httpClient';
import type { ConsentInput } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const CONSENT_VERSION = '1.0';

export function ConsumerLoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated, requestOtp, verifyOtp } = useAuth();

  const [step, setStep] = useState<'phone' | 'verify'>('phone');
  const [rawPhone, setRawPhone] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [expiresInSeconds, setExpiresInSeconds] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');

  // Ley 25.326: TERMS y PRIVACY requeridos por separado; MARKETING opcional y desmarcado por defecto.
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [acceptedMarketing, setAcceptedMarketing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleRequestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const normalized = normalizePhoneInput(rawPhone);
    if (!isValidE164Phone(normalized)) {
      setErrorMessage(
        'Ingresá un teléfono válido en formato internacional E.164 (por ejemplo +5492974123456).',
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await requestOtp({
        phone: normalized,
        purpose: 'AUTH',
      });
      setNormalizedPhone(normalized);
      setExpiresInSeconds(response.expiresInSeconds);
      setStep('verify');
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 429) {
          setErrorMessage(
            'Alcanzaste el límite de solicitudes de código. Esperá unos minutos e intentá nuevamente.',
          );
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage('No pudimos solicitar el código OTP.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedCode = code.trim();
    if (trimmedCode.length < 4) {
      setErrorMessage('Ingresá el código OTP recibido en tu teléfono.');
      return;
    }

    if (!acceptedTerms || !acceptedPrivacy) {
      setErrorMessage(
        'Para continuar debés aceptar los Términos y Condiciones y la Política de Privacidad.',
      );
      return;
    }

    const consents: ConsentInput[] = [
      { scope: 'TERMS', version: CONSENT_VERSION, granted: acceptedTerms },
      { scope: 'PRIVACY', version: CONSENT_VERSION, granted: acceptedPrivacy },
      { scope: 'MARKETING', version: CONSENT_VERSION, granted: acceptedMarketing },
    ];

    setSubmitting(true);
    try {
      await verifyOtp({
        phone: normalizedPhone,
        code: trimmedCode,
        purpose: 'AUTH',
        fullName: fullName.trim() || undefined,
        consents,
      });
      navigate('/perfil', { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setErrorMessage(
            'El código ingresado es incorrecto, expiró o ya fue utilizado.',
          );
        } else if (error.status === 429) {
          setErrorMessage(
            'Superaste el máximo de intentos permitidos. Solicitá un nuevo código más tarde.',
          );
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage('No pudimos verificar el código OTP.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ConsumerLayout>
      <div className="mx-auto max-w-lg space-y-4">
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Ingresar como consumidor</h1>
            <StatusBadge label="Acceso por teléfono (OTP)" tone="brand" />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Usá tu número celular para crear tu cuenta o iniciar sesión sin recordar
            contraseñas.
          </p>
        </header>

        {isAuthenticated ? (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <h2 className="text-sm font-semibold text-emerald-900">
              Ya tenés una sesión activa
            </h2>
            <p className="mt-1 text-xs text-emerald-800">
              Podés revisar tus datos o cerrar sesión desde la pantalla de Perfil.
            </p>
            <Link
              to="/perfil"
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Ir a Mi Perfil
            </Link>
          </section>
        ) : step === 'phone' ? (
          <form
            onSubmit={handleRequestOtp}
            noValidate
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
          >
            <div>
              <label
                htmlFor="consumer-phone"
                className="block text-sm font-semibold text-slate-800"
              >
                Número de teléfono (E.164)
              </label>
              <input
                id="consumer-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+5492974123456"
                value={rawPhone}
                onChange={(event) => setRawPhone(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Ejemplo para Caleta Olivia: <code>+549297...</code> (se quitan espacios y
                guiones automáticamente).
              </p>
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
              {submitting ? 'Enviando código...' : 'Solicitar código OTP'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleVerifyOtp}
            noValidate
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <span>
                Código enviado a <strong>{normalizedPhone}</strong>
                {expiresInSeconds ? ` (vence en ${expiresInSeconds}s)` : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setCode('');
                  setErrorMessage(null);
                }}
                className="font-semibold text-brand-700 hover:underline"
              >
                Cambiar teléfono
              </button>
            </div>

            <div>
              <label
                htmlFor="consumer-otp-code"
                className="block text-sm font-semibold text-slate-800"
              >
                Código de verificación (OTP)
              </label>
              <input
                id="consumer-otp-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tracking-widest text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="consumer-fullname"
                className="block text-sm font-semibold text-slate-800"
              >
                Nombre y apellido <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="consumer-fullname"
                name="fullName"
                type="text"
                autoComplete="name"
                placeholder="Ej. Sofía Martínez"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
              />
            </div>

            <fieldset className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <legend className="px-1 text-xs font-semibold text-slate-700">
                Consentimientos (Ley 25.326)
              </legend>

              <label className="flex items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(event) => setAcceptedTerms(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700"
                />
                <span>
                  Acepto los <strong>Términos y Condiciones</strong> de uso de la
                  plataforma (obligatorio).
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={acceptedPrivacy}
                  onChange={(event) => setAcceptedPrivacy(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700"
                />
                <span>
                  Acepto la <strong>Política de Privacidad</strong> y tratamiento de datos
                  (obligatorio).
                </span>
              </label>

              <label className="flex items-start gap-2.5 border-t border-slate-200 pt-2.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={acceptedMarketing}
                  onChange={(event) => setAcceptedMarketing(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700"
                />
                <span>
                  Deseo recibir novedades y promociones comerciales (<strong>opcional</strong>
                  : no condiciona el uso de tus tarjetas).
                </span>
              </label>
            </fieldset>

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
              {submitting ? 'Verificando...' : 'Confirmar código e ingresar'}
            </button>
          </form>
        )}
      </div>
    </ConsumerLayout>
  );
}
