import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Link } from 'react-router';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { ApiError } from '../../shared/api/httpClient';
import type { IssueQrResult } from '../../shared/api/types';
import { useAuth } from '../../shared/auth/authContextStore';
import { StatusBadge } from '../../shared/ui/StatusBadge';

export function ConsumerQrPage() {
  const { isAuthenticated, consumerApi } = useAuth();
  const [qr, setQr] = useState<IssueQrResult | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!qr) {
      setImageDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(qr.token, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setImageDataUrl(url);
      })
      .catch(() => {
        if (active) setImageDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [qr]);

  useEffect(() => {
    if (!qr) return;
    const expiresAt = Date.parse(qr.expiresAt);
    const tick = () => {
      setRemainingSeconds(
        Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)),
      );
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [qr]);

  async function handleGenerate() {
    setGenerating(true);
    setErrorMessage(null);
    try {
      const issued = await consumerApi.issueQr();
      setQr(issued);
    } catch (error) {
      setQr(null);
      setErrorMessage(
        error instanceof ApiError ? error.message : 'No pudimos generar tu QR.',
      );
    } finally {
      setGenerating(false);
    }
  }

  const expired = qr !== null && remainingSeconds === 0;

  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <header className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-ink">Mi QR de identificación</h1>
            <StatusBadge
              label={isAuthenticated ? 'Cuenta verificada' : 'Sin sesión'}
              tone={isAuthenticated ? 'brand' : 'neutral'}
            />
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            Tu QR identifica tu cuenta en mostrador. Es firmado por el servidor, tiene
            vencimiento corto y solo puede usarse una vez.
          </p>
        </header>

        {!isAuthenticated ? (
          <section className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-ink">
              Requiere autenticación previa
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Para generar tu QR personal primero debés ingresar con tu email y
              contraseña, o con Google.
            </p>
            <Link
              to="/ingresar"
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
            >
              Ir a ingresar
            </Link>
          </section>
        ) : (
          <section className="rounded-2xl border border-line bg-surface-raised p-4 text-center shadow-xs sm:p-5">
            {qr && !expired && imageDataUrl ? (
              <div className="space-y-3">
                <img
                  src={imageDataUrl}
                  alt="Código QR personal"
                  className="mx-auto h-64 w-64 max-w-full rounded-xl border border-line bg-white p-2"
                />
                <p className="text-xs text-ink-muted">
                  Vence en <strong>{remainingSeconds}s</strong>. Pedile al comercio que lo
                  escanee ahora.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-ink">
                  {expired ? 'Tu QR venció' : 'Generá tu QR para mostrarlo en el comercio'}
                </p>
                <p className="text-xs text-ink-muted">
                  El código se genera bajo demanda y no contiene tu teléfono ni datos
                  personales legibles.
                </p>
              </div>
            )}

            {errorMessage && (
              <div role="alert" className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {errorMessage}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
            >
              {generating
                ? 'Generando...'
                : qr && !expired
                  ? 'Generar nuevo QR'
                  : 'Generar mi QR'}
            </button>
            {qr && !expired && (
              <p className="mt-2 text-[11px] text-ink-soft">
                Generar uno nuevo invalida el anterior.
              </p>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5">
          <h2 className="text-sm font-semibold text-ink">Cómo usar tu QR</h2>
          <ul className="mt-2 space-y-1.5 text-xs text-ink-muted">
            <li>Mostralo al personal del comercio para que identifique tu cuenta.</li>
            <li>El comercio registra la acreditación de sellos/puntos o el canje de recompensas.</li>
            <li>Tu QR nunca contendrá tu teléfono, saldo, puntos ni información personal legible.</li>
            <li>Es de un solo uso y vence en pocos segundos; generá uno nuevo si es necesario.</li>
          </ul>
        </section>
      </div>
    </ConsumerLayout>
  );
}
