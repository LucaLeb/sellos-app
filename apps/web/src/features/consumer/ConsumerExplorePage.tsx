import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';
import { StagePlaceholderCard } from '../../shared/ui/StagePlaceholderCard';
import { StatusBadge } from '../../shared/ui/StatusBadge';

const DIRECTORY_CATEGORIES = [
  'Gastronomía y cafeterías',
  'Almacenes y cercanía',
  'Farmacias y salud',
  'Indumentaria y estética',
  'Servicios locales',
];

export function ConsumerExplorePage() {
  return (
    <ConsumerLayout>
      <div className="space-y-4">
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Explorar comercios</h1>
            <StatusBadge label="Acceso público sin registro" tone="success" />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            La exploración del directorio local en Caleta Olivia es libre y no exige
            iniciar sesión. Solo necesitarás una cuenta cuando acumules o canjees
            beneficios.
          </p>
        </header>

        <StagePlaceholderCard
          title="Directorio comercial de Caleta Olivia"
          stageLabel="Etapa 2 y Etapa 6"
          description="Todavía no hay comercios publicados porque el alta y la gestión de locales se habilitan en la Etapa 2 y el catálogo público completo en la Etapa 6. No mostramos comercios ni promociones ficticias."
          scopeNotes={[
            'Cuando existan espacios publicitarios pagos, se identificarán explícitamente con la etiqueta «Publicidad».',
            'Los programas de fidelización serán independientes por cada comercio.',
          ]}
        />

        <section
          aria-label="Categorías previstas del directorio"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Rubros previstos para la comunidad local
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {DIRECTORY_CATEGORIES.map((category) => (
              <span
                key={category}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                {category}
              </span>
            ))}
          </div>
        </section>
      </div>
    </ConsumerLayout>
  );
}
