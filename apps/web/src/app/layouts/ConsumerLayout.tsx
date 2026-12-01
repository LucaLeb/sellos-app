import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { useAuth } from '../../shared/auth/authContextStore';

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
  icon: (active: boolean) => ReactNode;
}

const CONSUMER_NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Inicio',
    end: true,
    icon: (active) => (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? 2.2 : 1.8}
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z"
        />
      </svg>
    ),
  },
  {
    to: '/tarjetas',
    label: 'Tarjetas',
    icon: (active) => (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? 2.2 : 1.8}
        className="h-5 w-5"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path strokeLinecap="round" d="M3 10h18M7 15h4" />
      </svg>
    ),
  },
  {
    to: '/mi-qr',
    label: 'Mi QR',
    icon: (active) => (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? 2.2 : 1.8}
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
        <path strokeLinecap="round" d="M14 14h3v3h-3zM20 14v6M14 20h6" />
      </svg>
    ),
  },
  {
    to: '/explorar',
    label: 'Explorar',
    icon: (active) => (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? 2.2 : 1.8}
        className="h-5 w-5"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path strokeLinecap="round" d="m20 20-3.5-3.5" />
      </svg>
    ),
  },
  {
    to: '/perfil',
    label: 'Perfil',
    icon: (active) => (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? 2.2 : 1.8}
        className="h-5 w-5"
        aria-hidden="true"
      >
        <circle cx="12" cy="8" r="4" />
        <path strokeLinecap="round" d="M4 20a8 8 0 0 1 16 0" />
      </svg>
    ),
  },
];

export interface ConsumerLayoutProps {
  children: ReactNode;
}

export function ConsumerLayout({ children }: ConsumerLayoutProps) {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface-raised/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <img
              src="/icons/icon-192.png?v=2"
              alt="Sellos Kravix"
              className="h-10 w-10 shrink-0 rounded-full border border-brand-500/30 object-cover shadow-[0_0_18px_rgba(83,168,220,0.18)]"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">Sellos Kravix</p>
              <p className="truncate text-[11px] text-ink-soft">Caleta Olivia</p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              to="/comercio"
              className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-hover"
            >
              Comercios
            </Link>
            <Link
              to="/superadmin"
              className="hidden rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-hover sm:inline-flex"
            >
              Admin
            </Link>
            <Link
              to={isAuthenticated ? '/perfil' : '/ingresar'}
              className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-800"
            >
              {isAuthenticated ? user?.fullName?.split(' ')[0] || 'Mi cuenta' : 'Ingresar'}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-3 pt-4 pb-24 sm:px-6 sm:pt-6">
        {children}
      </main>

      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="mx-auto grid max-w-4xl grid-cols-5">
          {CONSUMER_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-w-0 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition ${
                  isActive
                    ? 'text-brand-500'
                    : 'text-ink-soft hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {item.icon(isActive)}
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
