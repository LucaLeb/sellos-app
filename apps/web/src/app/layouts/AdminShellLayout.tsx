import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

export interface AdminNavItem {
  id: string;
  label: string;
  badge?: string;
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
            className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
              item.active
                ? 'bg-brand-50 text-brand-700'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="truncate">{item.label}</span>
            {item.badge && (
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {item.badge}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <aside className="hidden border-r border-slate-200 bg-white md:flex md:w-64 md:shrink-0 md:flex-col">
        <div className="border-b border-slate-200 px-5 py-4">
          <p className="text-[11px] font-semibold tracking-wide text-brand-700 uppercase">
            {areaLabel}
          </p>
          <p className="mt-0.5 text-base font-bold text-slate-900">{title}</p>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>

        <nav aria-label={`Navegación ${title}`} className="flex-1 overflow-y-auto p-3">
          {renderNavList()}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <Link
            to="/"
            className="flex w-full items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Volver a PWA Consumidor
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-3 py-3 sm:px-6 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-semibold tracking-wide text-brand-700 uppercase">
                {areaLabel}
              </p>
              <p className="truncate text-sm font-bold text-slate-900">{title}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                PWA
              </Link>
              <button
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
                onClick={() => setMobileMenuOpen((open) => !open)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                {mobileMenuOpen ? 'Cerrar' : 'Menú'}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <nav
              aria-label={`Menú móvil ${title}`}
              className="mt-3 border-t border-slate-100 pt-3"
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
