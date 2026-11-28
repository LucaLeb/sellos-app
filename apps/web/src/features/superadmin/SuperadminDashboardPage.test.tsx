import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/routes';
import { AuthProvider } from '../../shared/auth/AuthContext';
import { saveStoredSession } from '../../shared/auth/sessionStorage';

describe('SuperadminDashboardPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('muestra acceso de superadministración cuando no hay sesión', () => {
    render(
      <MemoryRouter initialEntries={['/superadmin']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /acceso de superadministración/i }),
    ).toBeInTheDocument();
  });

  it('deniega acceso en UI cuando isPlatformAdmin es false', async () => {
    saveStoredSession({ accessToken: 'jwt-user', refreshToken: 'ref-user' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 'usr-non-admin',
            phone: null,
            email: 'user@local.com',
            fullName: 'Usuario Común',
            isPlatformAdmin: false,
          },
          memberships: [],
        }),
        { status: 200 },
      ),
    );

    render(
      <MemoryRouter initialEntries={['/superadmin']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: /acceso denegado \(403\)/i }),
    ).toBeInTheDocument();
  });

  it('renderiza módulos de gobernanza cuando isPlatformAdmin es true', async () => {
    saveStoredSession({ accessToken: 'jwt-sa', refreshToken: 'ref-sa' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 'usr-sa',
            phone: null,
            email: 'root@selloskravix.com',
            fullName: 'Superadmin Plataforma',
            isPlatformAdmin: true,
          },
          memberships: [],
        }),
        { status: 200 },
      ),
    );

    render(
      <MemoryRouter initialEntries={['/superadmin']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Platform Admin')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /comercios y estados/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /auditoría y moderación/i }),
    ).toBeInTheDocument();
  });
});
