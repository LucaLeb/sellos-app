import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/routes';
import type { AuthApi } from '../../shared/auth/authContextStore';
import type { ConsumerApi } from '../../shared/api/consumerApi';
import { AuthProvider } from '../../shared/auth/AuthContext';
import { saveStoredSession } from '../../shared/auth/sessionStorage';

describe('ConsumerQrPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('emite un QR real bajo demanda para un consumidor autenticado', async () => {
    saveStoredSession({ accessToken: 'jwt-consumer', refreshToken: 'ref-consumer' });

    const authApi = {
      getMe: vi.fn().mockResolvedValue({
        user: {
          id: 'usr-consumer',
          phone: '+5492974111222',
          email: null,
          fullName: 'Lucía Gómez',
          isPlatformAdmin: false,
          status: 'ACTIVE',
        },
        memberships: [],
      }),
    } as unknown as AuthApi;

    const consumerApi = {
      issueQr: vi.fn().mockResolvedValue({
        token: 'payload.signature',
        manualCode: 'ABCD-EFGH',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        expiresInSeconds: 60,
      }),
    } as unknown as ConsumerApi;

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/mi-qr']}>
        <AuthProvider authApiOverride={authApi} consumerApiOverride={consumerApi}>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(
      await screen.findByRole('button', { name: /generar mi qr/i }),
    );

    expect(consumerApi.issueQr).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole('button', { name: /generar nuevo qr/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('ABCD-EFGH')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /copiar código/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/nunca contendrá tu teléfono, saldo, puntos/i),
    ).toBeInTheDocument();
  });
});
