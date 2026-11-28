/**
 * Roles iniciales dentro de un comercio (tenant).
 * La verificación de permisos se realiza siempre en el backend.
 */
export const TENANT_ROLES = [
  'OWNER',
  'ADMIN',
  'MANAGER',
  'EMPLOYEE',
] as const;

export type TenantRole = (typeof TENANT_ROLES)[number];

/**
 * Estados posibles de la suscripción de un comercio.
 */
export const SUBSCRIPTION_STATUSES = [
  'trial',
  'pending',
  'active',
  'past_due',
  'paused',
  'cancelled',
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/**
 * Tipos de programas de fidelización contemplados por la plataforma.
 */
export const LOYALTY_PROGRAM_TYPES = ['STAMPS', 'POINTS'] as const;

export type LoyaltyProgramType = (typeof LOYALTY_PROGRAM_TYPES)[number];
