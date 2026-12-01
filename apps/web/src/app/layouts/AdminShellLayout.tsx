import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

export interface AdminNavItem {
  id: string;
  label: string;
  active?: boolean;
  onSelect?: () => void;
}

export interface AdminShellLayoutProps {
  areaLabel: string;
  title: string;
  subtitle: string;
  navItems: AdminNavItem[];
  children: ReactNode;
}

export function AdminShellLayout({
  areaLabel,
  title,
  subtitle,
  navItems,
  children,
}: AdminShellLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderNavList = (onNavigate?: () => void) => (
    <ul className="space-y-1">
      {navItems.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => {
              item.onSelect?.();
              onNavigate?.();
            }}
            className={`flex w-full items-center gap-2 rounded-xl border-l-2 px-3 py-2 text-left text-sm font-medium transition ${
              item.active
                ? 'border-brand-500 bg-brand-500/10 text-brand-500'
                : 'border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink'
            }`}
          >
            <span className="truncate">{item.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-screen bg-surface text-ink md:flex">
      <aside className="hidden border-r border-line bg-surface-raised md:flex md:w-64 md:shrink-0 md:flex-col">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <img
            src="/icons/icon-192.png?v=2"
            alt="Sellos Kravix"
            className="h-10 w-10 shrink-0 rounded-full border border-brand-500/30 object-cover shadow-[0_0_18px_rgba(83,168,220,0.18)]"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-wide text-brand-500 uppercase">
              {areaLabel}
            </p>
            <p className="mt-0.5 truncate text-base font-bold text-ink">{title}</p>
            <p className="mt-0.5 truncate text-xs text-ink-soft">{subtitle}</p>
          </div>
        </div>

        <nav aria-label={`Navegación ${title}`} className="flex-1 overflow-y-auto p-3">
          {renderNavList()}
        </nav>

        <div className="border-t border-line p-3">
          <Link
            to="/"
            className="flex w-full items-center justify-center rounded-xl border border-line px-3 py-2 text-xs font-semibold text-ink-muted transition hover:bg-surface-hover"
          >
            Volver a PWA Consumidor
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-surface-raised px-3 py-3 sm:px-6 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <img
                src="/icons/icon-192.png?v=2"
                alt="Sellos Kravix"
                className="h-9 w-9 shrink-0 rounded-full border border-brand-500/30 object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold tracking-wide text-brand-500 uppercase">
                  {areaLabel}
                </p>
                <p className="truncate text-sm font-bold text-ink">{title}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/"
                className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted"
              >
                PWA
              </Link>
              <button
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
                onClick={() => setMobileMenuOpen((open) => !open)}
                className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink-muted"
              >
                {mobileMenuOpen ? 'Cerrar' : 'Menú'}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <nav
              aria-label={`Menú móvil ${title}`}
              className="mt-3 border-t border-line pt-3"
            >
              {renderNavList(() => setMobileMenuOpen(false))}
            </nav>
          )}
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
