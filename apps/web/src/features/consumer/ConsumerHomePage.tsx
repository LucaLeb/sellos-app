import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { PublicMerchantListItem } from '../../shared/api/types';
import { publicApi } from '../../shared/api/publicApi';
import { useAuth } from '../../shared/auth/authContextStore';
import { HealthStatusWidget } from '../../shared/ui/HealthStatusWidget';
import { StatusBadge } from '../../shared/ui/StatusBadge';
import { ConsumerLayout } from '../../app/layouts/ConsumerLayout';

export function ConsumerHomePage() {
  const { isAuthenticated, user } = useAuth();
  const [featured, setFeatured] = useState<PublicMerchantListItem[]>([]);

  useEffect(() => {
    let active = true;
    publicApi
      .listMerchants({ pageSize: 3 })
      .then((response) => {
        if (active) setFeatured(response.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <ConsumerLayout>
      <div className="space-y-4 sm:space-y-6">
        <section className="relative overflow-hidden rounded-2xl border border-brand-500/30 bg-gradient-to-br from-brand-700 via-brand-800 to-surface-raised p-5 text-white shadow-[0_0_45px_rgba(83,168,220,0.12)] sm:p-7">
          <div className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-gold/10 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold">
                Directorio local
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-ink-muted">
                Caleta Olivia, Santa Cruz
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Fidelización y comercios locales en un solo lugar
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
              Descubrí comercios de Caleta Olivia, sumá sellos o puntos y canjeá beneficios
              desde una sola cuenta. Podés explorar sin registrarte; para acumular, ingresá
              con tu teléfono por código OTP.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/explorar"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-surface transition hover:bg-gold-glow"
              >
                Explorar directorio
              </Link>
              <Link
                to={isAuthenticated ? '/perfil' : '/ingresar'}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                {isAuthenticated
                  ? `Sesión activa (${user?.phone ?? user?.email ?? 'usuario'})`
                  : 'Ingresar con teléfono (OTP)'}
              </Link>
            </div>
          </div>
        </section>

        <section
          aria-label="Experiencias de la plataforma"
          className="grid gap-3 sm:grid-cols-3"
        >
          <article className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">PWA Consumidor</h2>
              <StatusBadge label="Activa" tone="brand" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              Navegación pública en Inicio y Explorar, acceso por OTP en /ingresar y
              gestión real de sesión en Perfil.
            </p>
            <Link
              to="/tarjetas"
              className="mt-3 inline-block text-xs font-semibold text-brand-500 hover:underline"
            >
              Ver estado de tarjetas →
            </Link>
          </article>

          <article className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Panel Comercio</h2>
              <StatusBadge label="Disponible" tone="success" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              Acceso para dueños, administradores, encargados y empleados con validación
              de roles en backend.
            </p>
            <Link
              to="/comercio"
              className="mt-3 inline-block text-xs font-semibold text-brand-500 hover:underline"
            >
              Ir al panel de comercio →
            </Link>
          </article>

          <article className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Superadmin</h2>
              <StatusBadge label="Disponible" tone="success" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              Gobernanza global de plataforma, comercios, suscripciones y auditoría con
              permisos verificados en servidor.
            </p>
            <Link
              to="/superadmin"
              className="mt-3 inline-block text-xs font-semibold text-brand-500 hover:underline"
            >
              Ir a superadministración →
            </Link>
          </article>
        </section>

        {featured.length > 0 && (
          <section
            aria-label="Comercios destacados"
            className="rounded-2xl border border-line bg-surface-raised p-4 shadow-xs sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Comercios destacados</h2>
              <Link to="/explorar" className="text-xs font-semibold text-brand-500 hover:underline">
                Ver todo el directorio →
              </Link>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {featured.map((merchant) => (
                <Link
                  key={merchant.id}
                  to={`/comercios/${merchant.slug}`}
                  onClick={() => {
                    if (merchant.sponsoredCampaignId) {
                      void publicApi
                        .trackAdClick(merchant.sponsoredCampaignId)
                        .catch(() => undefined);
                    }
                  }}
                  className="rounded-xl border border-line bg-surface p-3 transition hover:border-brand-500/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-ink">
                      {merchant.name}
                    </p>
                    {merchant.sponsored && <StatusBadge label="Publicidad" tone="gold" />}
                  </div>
                  <p className="mt-1 truncate text-xs text-ink-muted">
                    {merchant.category?.name ?? 'Comercio local'}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <HealthStatusWidget />
      </div>
    </ConsumerLayout>
  );
}
