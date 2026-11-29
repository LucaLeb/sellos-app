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
 * Estados posibles de un comercio (tenant).
 * PENDING: alta solicitada, pendiente de aprobación de plataforma.
 */
export const TENANT_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED'] as const;

export type TenantStatus = (typeof TENANT_STATUSES)[number];

/**
 * Estados operativos de una sucursal. La desactivación es lógica (soft delete).
 */
export const BRANCH_STATUSES = ['ACTIVE', 'INACTIVE'] as const;

export type BranchStatus = (typeof BRANCH_STATUSES)[number];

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
