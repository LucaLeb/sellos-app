import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MerchantApi } from '../../shared/api/merchantApi';
import { AuthProvider } from '../../shared/auth/AuthContext';
import { MerchantProfilePanel } from './MerchantProfilePanel';

function buildProfileResponse(description: string) {
  return {
    tenant: {
      id: 'ten-1',
      name: 'Café Sur',
      slug: 'cafe-sur',
      status: 'ACTIVE' as const,
    },
    profile: {
      id: 'prof-1',
      tenantId: 'ten-1',
      categoryId: 'cat-1',
      description,
      publicPhone: '+5492974000000',
      whatsapp: null,
      website: null,
      addressLine: 'San Martín 123',
      city: 'Caleta Olivia',
      province: 'Santa Cruz',
      logoUrl: null,
      coverUrl: null,
      createdAt: '2026-11-28T00:00:00.000Z',
      updatedAt: '2026-11-28T00:00:00.000Z',
    },
    category: {
      id: 'cat-1',
      slug: 'gastronomia',
      name: 'Gastronomía y cafeterías',
      sortOrder: 10,
    },
  };
}

describe('MerchantProfilePanel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('carga el perfil real y guarda cambios contra la API del comercio', async () => {
    const merchantApi = {
      listCategories: vi.fn().mockResolvedValue([
        {
          id: 'cat-1',
          slug: 'gastronomia',
          name: 'Gastronomía y cafeterías',
          sortOrder: 10,
        },
      ]),
      getProfile: vi.fn().mockResolvedValue(buildProfileResponse('Rico café')),
      updateProfile: vi
        .fn()
        .mockResolvedValue(buildProfileResponse('Café de especialidad')),
    } as unknown as MerchantApi;

    const user = userEvent.setup();
    render(
      <AuthProvider merchantApiOverride={merchantApi}>
        <MerchantProfilePanel tenantId="ten-1" />
      </AuthProvider>,
    );

    expect(await screen.findByDisplayValue('Café Sur')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Rico café')).toBeInTheDocument();

    const description = screen.getByLabelText(/descripción/i);
    await user.clear(description);
    await user.type(description, 'Café de especialidad');
    await user.click(screen.getByRole('button', { name: /guardar perfil/i }));

    expect(await screen.findByText(/perfil del comercio actualizado/i)).toBeInTheDocument();
    expect(merchantApi.updateProfile).toHaveBeenCalledWith(
      'ten-1',
      expect.objectContaining({
        name: 'Café Sur',
        categoryId: 'cat-1',
        description: 'Café de especialidad',
      }),
    );
  });
});
