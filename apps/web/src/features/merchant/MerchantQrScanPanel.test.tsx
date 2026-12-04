import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MerchantApi } from '../../shared/api/merchantApi';
import { AuthProvider } from '../../shared/auth/AuthContext';
import { MerchantQrScanPanel } from './MerchantQrScanPanel';

describe('MerchantQrScanPanel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('valida un QR contra la API y muestra el cliente identificado', async () => {
    const merchantApi = {
      listBranches: vi.fn().mockResolvedValue([
        {
          id: 'br-1',
          tenantId: 'ten-1',
          name: 'Sucursal Centro',
          addressLine: 'San Martín 123',
          city: 'Caleta Olivia',
          province: 'Santa Cruz',
          phone: null,
          isPrimary: true,
          status: 'ACTIVE',
          businessHours: [],
          createdAt: '2026-11-28T00:00:00.000Z',
          updatedAt: '2026-11-28T00:00:00.000Z',
        },
      ]),
      scanQr: vi.fn().mockResolvedValue({
        customer: { id: 'usr-1', displayName: 'Lucía Gómez', phoneVerified: true },
        tenantId: 'ten-1',
        branch: { id: 'br-1', name: 'Sucursal Centro' },
        consumedAt: '2026-11-28T12:00:00.000Z',
      }),
      listLoyaltyPrograms: vi.fn().mockResolvedValue([]),
      listPromotions: vi.fn().mockResolvedValue([]),
      getCustomerLoyalty: vi.fn().mockResolvedValue({
        user: {
          id: 'usr-1',
          fullName: 'Lucía Gómez',
          email: null,
          phone: null,
          displayName: null,
        },
        programs: [],
      }),
    } as unknown as MerchantApi;

    const user = userEvent.setup();
    render(
      <AuthProvider merchantApiOverride={merchantApi}>
        <MerchantQrScanPanel tenantId="ten-1" />
      </AuthProvider>,
    );

    expect(await screen.findByRole('option', { name: /sucursal centro/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/código manual o contenido/i), 'abcd-efgh');
    await user.click(screen.getByRole('button', { name: /validar código/i }));

    expect(await screen.findByText('Lucía Gómez')).toBeInTheDocument();
    expect(merchantApi.scanQr).toHaveBeenCalledWith('ten-1', {
      token: 'payload.signature',
      branchId: 'br-1',
    });
  });
});
