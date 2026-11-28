import { Link } from 'react-router';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { useAuth } from '../../shared/auth/authContextStore';
import { StagePlaceholderCard } from '../../shared/ui/StagePlaceholderCard';
import { StatusBadge } from '../../shared/ui/StatusBadge';

export function ConsumerQrPage() {
  const { isAuthenticated } = useAuth();

  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Mi QR de identificación</h1>
            <StatusBadge
              label={isAuthenticated ? 'Cuenta verificada' : 'Sin sesión'}
              tone={isAuthenticated ? 'brand' : 'neutral'}
            />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Tu código QR se utilizará en mostrador para acreditar visitas o validar
            canjes sin exponer datos personales.
          </p>
        </header>

        {!isAuthenticated && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Requiere autenticación previa
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Para generar un identificador QR en etapas futuras primero debés validar tu
              teléfono mediante código OTP.
            </p>
            <Link
              to="/ingresar"
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
            >
              Ir a ingresar
            </Link>
          </section>
        )}

        <StagePlaceholderCard
          title="Diseño seguro del código QR"
          stageLabel="Etapa 3"
          description="La emisión de códigos QR firmados se implementará en la Etapa 3 junto al módulo de consumidores. En Etapa 1 no generamos códigos simulados ni incrustamos datos sensibles."
          scopeNotes={[
            'El QR nunca contendrá tu teléfono, saldo, puntos ni información personal legible.',
            'Tendrá firma criptográfica del servidor, vencimiento corto y nonce de un solo uso para evitar reutilización.',
          ]}
        />
      </div>
    </ConsumerLayout>
  );
}
