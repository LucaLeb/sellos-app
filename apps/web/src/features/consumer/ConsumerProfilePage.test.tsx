import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/routes';
import { AuthProvider } from '../../shared/auth/AuthContext';
import { loadStoredSession, saveStoredSession } from '../../shared/auth/sessionStorage';

describe('ConsumerProfilePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('carga datos reales desde /auth/me y cierra todas las sesiones al revocar', async () => {
    saveStoredSession({
      accessToken: 'jwt-valid',
      refreshToken: 'ref-valid',
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;

        if (url.includes('/auth/me')) {
          return new Response(
            JSON.stringify({
              user: {
                id: 'usr-123',
                phone: '+5492974111222',
                email: null,
                fullName: 'Mateo Díaz',
                isPlatformAdmin: false,
                status: 'ACTIVE',
              },
              memberships: [],
            }),
            { status: 200 },
          );
        }

        if (url.includes('/consumer/profile')) {
          return new Response(
            JSON.stringify({
              user: {
                id: 'usr-123',
                phone: '+5492974111222',
                email: null,
                fullName: 'Mateo Díaz',
                phoneVerified: true,
                phoneVerifiedAt: '2026-11-28T00:00:00.000Z',
                status: 'ACTIVE',
              },
              profile: null,
            }),
            { status: 200 },
          );
        }

        if (url.includes('/consumer/referral')) {
          return new Response(
            JSON.stringify({ code: 'ABC123DEF4', referrals: [] }),
            { status: 200 },
          );
        }

        if (url.includes('/auth/logout')) {
          return new Response(JSON.stringify({ revoked: true }), {
            status: 200,
          });
        }

        throw new Error(`Unexpected fetch: ${url}`);
      });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/perfil']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Mateo Díaz')).toBeInTheDocument();
    expect(screen.getByText('+5492974111222')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /cerrar en todos los dispositivos/i }),
    );

    expect(
      await screen.findByRole('heading', { name: /todavía no iniciaste sesión/i }),
    ).toBeInTheDocument();
    expect(loadStoredSession()).toBeNull();
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/auth/logout',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ refreshToken: 'ref-valid', allSessions: true }),
      }),
    );
  });
});
