import { Link } from 'react-router';
import { LOYALTY_PROGRAM_TYPES } from '@loyalty/shared-types';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { useAuth } from '../../shared/auth/authContextStore';
import { StagePlaceholderCard } from '../../shared/ui/StagePlaceholderCard';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const PROGRAM_LABELS: Record<(typeof LOYALTY_PROGRAM_TYPES)[number], string> = {
  STAMPS: 'Tarjetas por sellos',
  POINTS: 'Programas por puntos',
};

export function ConsumerCardsPage() {
  const { isAuthenticated } = useAuth();

  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Mis tarjetas</h1>
            <StatusBadge
              label={isAuthenticated ? 'Sesión activa' : 'Requiere cuenta'}
              tone={isAuthenticated ? 'success' : 'warning'}
            />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Cada comercio administra sus propios sellos, puntos y premios de manera
            aislada. Los saldos nunca se comparten ni se mezclan entre comercios.
          </p>
        </header>

        {!isAuthenticated ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-amber-900">
              Iniciá sesión para vincular tus tarjetas
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              Podés navegar libremente sin cuenta, pero para consultar o acumular sellos
              y puntos necesitás identificarte con tu número de teléfono.
            </p>
            <Link
              to="/ingresar"
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
            >
              Ingresar con OTP
            </Link>
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Sin tarjetas activas por el momento
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Tu cuenta está autenticada correctamente, pero la emisión y acumulación de
              tarjetas de fidelización se habilitará en la Etapa 4.
            </p>
          </section>
        )}

        <StagePlaceholderCard
          title="Motor de fidelización multicomercio"
          stageLabel="Etapa 4"
          description="En Etapa 1 solo preparamos la estructura de navegación y contratos compartidos, sin simular saldos ni movimientos inexistentes."
          scopeNotes={LOYALTY_PROGRAM_TYPES.map((type) => `${PROGRAM_LABELS[type]} (${type})`)}
        />
      </div>
    </ConsumerLayout>
  );
}
