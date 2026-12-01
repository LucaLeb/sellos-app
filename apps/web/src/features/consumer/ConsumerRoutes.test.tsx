import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/routes';
import { AuthProvider } from '../../shared/auth/AuthContext';

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('ConsumerRoutes', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza la navegación inferior en español y permite comprobar la API', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      if (url.includes('/public/merchants')) {
        return new Response(
          JSON.stringify({ items: [], total: 0, page: 1, pageSize: 3 }),
          { status: 200 },
        );
      }
      if (url.includes('/public/promotions')) {
        return new Response(
          JSON.stringify({ items: [], total: 0, page: 1, pageSize: 12 }),
          { status: 200 },
        );
      }
      if (url.includes('/health/live')) {
        return new Response(
          JSON.stringify({ status: 'ok', timestamp: '2026-11-26T15:00:00Z' }),
          { status: 200 },
        );
      }
      if (url.includes('/health/ready')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            database: 'up',
            timestamp: '2026-11-26T15:00:00Z',
          }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    const user = userEvent.setup();

    renderRoute('/');

    expect(
      screen.getByRole('heading', {
        name: /fidelización y comercios locales en un solo lugar/i,
      }),
    ).toBeInTheDocument();

    for (const label of ['Inicio', 'Tarjetas', 'Mi QR', 'Explorar', 'Perfil']) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }

    await user.click(
      screen.getByRole('button', { name: /comprobar estado de la api/i }),
    );
    expect(await screen.findByText(/Activa \(ok\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Conectada \(up\)/i)).toBeInTheDocument();
  });

  it('permite navegar /explorar sin autenticación y con búsqueda pública', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      if (url.includes('/public/categories')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes('/public/merchants')) {
        return new Response(
          JSON.stringify({ items: [], total: 0, page: 1, pageSize: 24 }),
          { status: 200 },
        );
      }
      if (url.includes('/public/promotions')) {
        return new Response(
          JSON.stringify({ items: [], total: 0, page: 1, pageSize: 12 }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderRoute('/explorar');

    expect(
      screen.getByRole('heading', { name: /explorar comercios/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/acceso público sin registro/i)).toBeInTheDocument();
    expect(
      screen.getByRole('searchbox', { name: /buscar comercios/i }),
    ).toBeInTheDocument();
  });

  it('muestra estados honestos de /tarjetas y /mi-qr sin datos falsos', () => {
    renderRoute('/tarjetas');
    expect(screen.getByRole('heading', { name: /mis tarjetas/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /iniciá sesión para vincular tus tarjetas/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/sellos acumulados/i)).not.toBeInTheDocument();

    renderRoute('/mi-qr');
    expect(
      screen.getByRole('heading', { name: /mi qr de identificación/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/nunca contendrá tu teléfono, saldo, puntos/i),
    ).toBeInTheDocument();
  });

  it('renderiza /perfil en estado invitado cuando no hay sesión', () => {
    renderRoute('/perfil');
    expect(screen.getByRole('heading', { name: /mi perfil/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /todavía no iniciaste sesión/i }),
    ).toBeInTheDocument();
  });
});
