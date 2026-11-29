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

describe('ConsumerLoginPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('valida teléfono E.164 antes de llamar a la API y normaliza espacios/guiones', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const user = userEvent.setup();
    renderLogin();

    const phoneInput = screen.getByLabelText(/número de teléfono/i);
    await user.type(phoneInput, '2974123456');
    await user.click(screen.getByRole('button', { name: /solicitar código otp/i }));

    expect(
      screen.getByText(/formato internacional e\.164/i),
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          challengeId: 'ch-1',
          expiresAt: '2026-11-26T15:10:00Z',
          expiresInSeconds: 300,
        }),
        { status: 201 },
      ),
    );

    await user.clear(phoneInput);
    await user.type(phoneInput, '+54 9 297-412-3456');
    await user.click(screen.getByRole('button', { name: /solicitar código otp/i }));

    const codeInput = await screen.findByLabelText(/código de verificación/i);
    expect(codeInput).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/auth/otp/request',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ phone: '+5492974123456', purpose: 'AUTH' }),
      }),
    );

    await user.type(codeInput, '9999');
    await user.click(screen.getByRole('button', { name: /cambiar teléfono/i }));
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          challengeId: 'ch-1b',
          expiresAt: '2026-11-26T15:15:00Z',
          expiresInSeconds: 300,
        }),
        { status: 201 },
      ),
    );
    await user.click(screen.getByRole('button', { name: /solicitar código otp/i }));
    expect(await screen.findByLabelText(/código de verificación/i)).toHaveValue('');
  });

  it('exige TERMS y PRIVACY separados y mantiene MARKETING opcional desmarcado por defecto', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            challengeId: 'ch-1',
            expiresAt: '2026-11-26T15:10:00Z',
            expiresInSeconds: 300,
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            accessToken: 'access-1',
            refreshToken: 'refresh-1',
            expiresIn: '15m',
            user: {
              id: 'u-1',
              phone: '+5492974123456',
              email: null,
              fullName: 'Lucía Pérez',
              isPlatformAdmin: false,
              memberships: [],
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: 'u-1',
              phone: '+5492974123456',
              email: null,
              fullName: 'Lucía Pérez',
              phoneVerified: true,
              phoneVerifiedAt: '2026-11-28T00:00:00.000Z',
              status: 'ACTIVE',
            },
            profile: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: 'ABC123DEF4', referrals: [] }),
          { status: 200 },
        ),
      );

    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText(/número de teléfono/i), '+5492974123456');
    await user.click(screen.getByRole('button', { name: /solicitar código otp/i }));

    const codeInput = await screen.findByLabelText(/código de verificación/i);
    await user.type(codeInput, '123456');
    await user.type(screen.getByLabelText(/nombre y apellido/i), 'Lucía Pérez');

    const marketingCheckbox = screen.getByRole('checkbox', {
      name: /novedades y promociones comerciales/i,
    });
    expect(marketingCheckbox).not.toBeChecked();

    await user.click(
      screen.getByRole('button', { name: /confirmar código e ingresar/i }),
    );
    expect(
      screen.getByText(/aceptar los términos y condiciones y la política de privacidad/i),
    ).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole('checkbox', { name: /términos y condiciones/i }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: /política de privacidad/i }),
    );
    await user.click(
      screen.getByRole('button', { name: /confirmar código e ingresar/i }),
    );

    expect(
      await screen.findByRole('heading', { name: /mi perfil/i }, { timeout: 5000 }),
    ).toBeInTheDocument();
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(4));
    expect(fetchSpy.mock.calls[1]?.[1]).toMatchObject({
      body: JSON.stringify({
        phone: '+5492974123456',
        code: '123456',
        purpose: 'AUTH',
        fullName: 'Lucía Pérez',
        consents: [
          { scope: 'TERMS', version: '1.0', granted: true },
          { scope: 'PRIVACY', version: '1.0', granted: true },
          { scope: 'MARKETING', version: '1.0', granted: false },
        ],
      }),
    });
  });

  it('muestra mensajes claros ante errores 401 y 429 en OTP', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            challengeId: 'ch-2',
            expiresAt: '2026-11-26T15:10:00Z',
            expiresInSeconds: 300,
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Invalid OTP' },), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429 }),
      );

    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText(/número de teléfono/i), '+5492974123456');
    await user.click(screen.getByRole('button', { name: /solicitar código otp/i }));

    await user.type(await screen.findByLabelText(/código de verificación/i), '000000');
    await user.click(
      screen.getByRole('checkbox', { name: /términos y condiciones/i }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: /política de privacidad/i }),
    );

    await user.click(
      screen.getByRole('button', { name: /confirmar código e ingresar/i }),
    );
    expect(
      await screen.findByText(/código ingresado es incorrecto, expiró o ya fue utilizado/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /confirmar código e ingresar/i }),
    );
    expect(
      await screen.findByText(/superaste el máximo de intentos permitidos/i),
    ).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });
});
