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

  it('renderiza la navegación inferior en español y no dispara fetch automático en /', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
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

    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'ok', timestamp: '2026-11-26T15:00:00Z' }), {
        status: 200,
      }),
    ).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ status: 'ok', database: 'up', timestamp: '2026-11-26T15:00:00Z' }),
        { status: 200 },
      ),
    );

    await user.click(
      screen.getByRole('button', { name: /comprobar estado de la api/i }),
    );
    expect(await screen.findByText(/Activa \(ok\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Conectada \(up\)/i)).toBeInTheDocument();
  });

  it('permite navegar /explorar sin autenticación ni comercios ficticios', () => {
    renderRoute('/explorar');

    expect(
      screen.getByRole('heading', { name: /explorar comercios/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/acceso público sin registro/i)).toBeInTheDocument();
    expect(screen.getByText(/etapa 2 y etapa 6/i)).toBeInTheDocument();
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
