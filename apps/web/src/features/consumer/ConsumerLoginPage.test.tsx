import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/routes';
import { AuthProvider } from '../../shared/auth/AuthContext';

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/ingresar']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function mockFetchByUrl(
  handlers: Record<string, () => Response | Promise<Response>>,
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const handler = Object.entries(handlers).find(([fragment]) =>
      url.includes(fragment),
    )?.[1];
    if (!handler) {
      throw new Error(`Unexpected fetch: ${url}`);
    }
    return handler();
  });
}

describe('ConsumerLoginPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('inicia sesión con email y contraseña', async () => {
    const fetchSpy = mockFetchByUrl({
      '/auth/login': () =>
        new Response(
          JSON.stringify({
            accessToken: 'access-1',
            refreshToken: 'refresh-1',
            expiresIn: '15m',
            user: {
              id: 'u-1',
              phone: null,
              email: 'sofia@example.com',
              fullName: 'Sofía Martínez',
              isPlatformAdmin: false,
              memberships: [],
            },
          }),
          { status: 200 },
        ),
      '/consumer/loyalty/accounts': () =>
        new Response(JSON.stringify([]), { status: 200 }),
    });

    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText(/^email$/i), 'SOFIA@example.com');
    await user.type(screen.getByLabelText(/^contraseña$/i), 'KravixDemo2026!');
    await user.click(screen.getByRole('button', { name: /^entrar$/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/v1/auth/login',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            identifier: 'sofia@example.com',
            password: 'KravixDemo2026!',
          }),
        }),
      );
    });
  });

  it('avisa cuando el email ya está registrado al crear cuenta', async () => {
    const fetchSpy = mockFetchByUrl({
      '/auth/register': () =>
        new Response(
          JSON.stringify({ message: 'Ya existe una cuenta con ese email.' }),
          { status: 409 },
        ),
    });

    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: /^crear cuenta$/i }));
    await user.type(
      screen.getByLabelText(/nombre y apellido/i),
      'Sofía Martínez',
    );
    await user.type(screen.getByLabelText(/^email$/i), 'sofia@example.com');
    await user.type(
      screen.getByLabelText(/^contraseña$/i),
      'KravixDemo2026!',
    );
    await user.type(
      screen.getByLabelText(/repetir contraseña/i),
      'KravixDemo2026!',
    );
    await user.click(screen.getByLabelText(/términos y condiciones/i));
    await user.click(screen.getByLabelText(/política de privacidad/i));
    await user.click(screen.getByRole('button', { name: /crear mi cuenta/i }));

    expect(await screen.findByText(/ya tiene una cuenta/i)).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/auth/register',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('exige aceptar términos y privacidad antes de crear la cuenta', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: /^crear cuenta$/i }));
    await user.type(screen.getByLabelText(/^email$/i), 'nueva@example.com');
    await user.type(
      screen.getByLabelText(/^contraseña$/i),
      'KravixDemo2026!',
    );
    await user.type(
      screen.getByLabelText(/repetir contraseña/i),
      'KravixDemo2026!',
    );
    await user.click(screen.getByRole('button', { name: /crear mi cuenta/i }));

    expect(
      screen.getByText(/debés aceptar términos y condiciones/i),
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
