import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/routes';
import { AuthProvider } from '../../shared/auth/AuthContext';
import { saveStoredSession } from '../../shared/auth/sessionStorage';

describe('MerchantDashboardPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('muestra formulario de ingreso y envía POST /api/v1/auth/login', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          accessToken: 'jwt-owner',
          refreshToken: 'ref-owner',
          expiresIn: '15m',
          user: {
            id: 'usr-owner',
            phone: null,
            email: 'owner@cafe.com',
            fullName: 'Carlos Owner',
            isPlatformAdmin: false,
            memberships: [
              {
                tenantId: 'ten-1',
                tenantSlug: 'cafe-sur',
                tenantName: 'Café Sur',
                role: 'OWNER',
                status: 'ACTIVE',
              },
            ],
          },
        }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/comercio']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/email o teléfono/i), 'owner@cafe.com');
    await user.type(screen.getByLabelText(/contraseña/i), 'Secret123!');
    await user.click(screen.getByRole('button', { name: /ingresar al panel/i }));

    expect(await screen.findByText('Café Sur')).toBeInTheDocument();
    expect(screen.getByText(/Propietario \(OWNER\)/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /suscripción y facturación/i })).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/auth/login',
      expect.objectContaining({
        method: 'POST',
      }),
    );
  });

  it('filtra navegación por TENANT_ROLES para EMPLOYEE y muestra estado vacío sin membresías', async () => {
    saveStoredSession({ accessToken: 'jwt-emp', refreshToken: 'ref-emp' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 'usr-emp',
            phone: null,
            email: 'caja@cafe.com',
            fullName: 'Ana Caja',
            isPlatformAdmin: false,
          },
          memberships: [
            {
              tenantId: 'ten-1',
              tenantSlug: 'cafe-sur',
              tenantName: 'Café Sur',
              role: 'EMPLOYEE',
              status: 'ACTIVE',
            },
          ],
        }),
        { status: 200 },
      ),
    );

    render(
      <MemoryRouter initialEntries={['/comercio']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Empleado \(EMPLOYEE\)/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /acreditación y canjes qr/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /suscripción y facturación/i }),
    ).not.toBeInTheDocument();

    window.localStorage.clear();
    saveStoredSession({ accessToken: 'jwt-consumer', refreshToken: 'ref-consumer' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 'usr-c',
            phone: '+5492974000001',
            email: null,
            fullName: 'Solo Consumidor',
            isPlatformAdmin: false,
          },
          memberships: [],
        }),
        { status: 200 },
      ),
    );

    render(
      <MemoryRouter initialEntries={['/comercio']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: /tu cuenta no tiene comercios asignados/i }),
    ).toBeInTheDocument();
  });

  it('bloquea módulos operativos y oculta "Comercio activo" si la membresía está SUSPENDED', async () => {
    saveStoredSession({ accessToken: 'jwt-susp', refreshToken: 'ref-susp' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 'usr-susp',
            phone: null,
            email: 'owner@suspendido.com',
            fullName: 'Owner Suspendido',
            isPlatformAdmin: false,
          },
          memberships: [
            {
              tenantId: 'ten-susp',
              tenantSlug: 'cafe-sur',
              tenantName: 'Café Sur',
              role: 'OWNER',
              status: 'SUSPENDED',
            },
          ],
        }),
        { status: 200 },
      ),
    );

    render(
      <MemoryRouter initialEntries={['/comercio']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: /no tenés membresías activas para operar/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Estado: SUSPENDED/i)).toBeInTheDocument();
    expect(screen.getByText(/Café Sur/i)).toBeInTheDocument();
    expect(screen.queryByText(/Comercio activo/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /suscripción y facturación/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /resumen operativo/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cerrar sesión/i })).toBeInTheDocument();
  });

  it('filtra solo membresías ACTIVE y reinicia activeSectionId a resumen al cambiar de comercio', async () => {
    saveStoredSession({ accessToken: 'jwt-multi', refreshToken: 'ref-multi' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            id: 'usr-multi',
            phone: null,
            email: 'multi@comercios.com',
            fullName: 'Usuario Multi',
            isPlatformAdmin: false,
          },
          memberships: [
            {
              tenantId: 'ten-susp',
              tenantSlug: 'kiosco-pausado',
              tenantName: 'Kiosco Pausado',
              role: 'OWNER',
              status: 'SUSPENDED',
            },
            {
              tenantId: 'ten-1',
              tenantSlug: 'cafe-sur',
              tenantName: 'Café Sur',
              role: 'OWNER',
              status: 'ACTIVE',
            },
            {
              tenantId: 'ten-2',
              tenantSlug: 'panaderia-norte',
              tenantName: 'Panadería Norte',
              role: 'EMPLOYEE',
              status: 'ACTIVE',
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/comercio']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Café Sur')).toBeInTheDocument();
    const selector = screen.getByLabelText(/cambiar comercio asignado/i);
    expect(selector.querySelectorAll('option')).toHaveLength(2);
    expect(screen.queryByRole('option', { name: /kiosco pausado/i })).not.toBeInTheDocument();

    const subButton = screen.getByRole('button', { name: /suscripción y facturación/i });
    await user.click(subButton);
    expect(subButton).toHaveClass('bg-brand-500/10');

    await user.selectOptions(selector, 'ten-2');

    expect(screen.getByText('Panadería Norte')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /suscripción y facturación/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /resumen operativo/i })).toHaveClass(
      'bg-brand-500/10',
    );
  });
});
