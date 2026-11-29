import { TENANT_ROLES, type TenantRole } from '@loyalty/shared-types';

export interface MerchantModuleItem {
  id: string;
  label: string;
  stage: string;
  description: string;
  allowedRoles: readonly TenantRole[];
}

export const TENANT_ROLE_LABELS: Record<TenantRole, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  MANAGER: 'Encargado',
  EMPLOYEE: 'Empleado',
};

export const MERCHANT_MODULES: readonly MerchantModuleItem[] = [
  {
    id: 'resumen',
    label: 'Resumen operativo',
    stage: 'Etapa 1',
    description: 'Contexto del comercio activo y verificación de membresía en servidor.',
    allowedRoles: TENANT_ROLES,
  },
  {
    id: 'operacion-qr',
    label: 'Acreditación y canjes QR',
    stage: 'Etapa 4',
    description:
      'Escaneo de QR, acreditación de sellos/puntos y canje de recompensas en mostrador.',
    allowedRoles: TENANT_ROLES,
  },
  {
    id: 'clientes',
    label: 'Clientes vinculados',
    stage: 'Etapa 4',
    description: 'Consulta de clientes vinculados y saldos de este comercio.',
    allowedRoles: ['OWNER', 'ADMIN', 'MANAGER'],
  },
  {
    id: 'programas',
    label: 'Programas y recompensas',
    stage: 'Etapa 4',
    description: 'Configuración de tarjetas por sellos, puntos y recompensas del comercio.',
    allowedRoles: ['OWNER', 'ADMIN'],
  },
  {
    id: 'promociones',
    label: 'Promociones y cupones',
    stage: 'Etapa 5',
    description: 'Cupones, descuentos, 2x1 y condiciones de canje del comercio.',
    allowedRoles: ['OWNER', 'ADMIN'],
  },
  {
    id: 'perfil-comercio',
    label: 'Perfil del comercio',
    stage: 'Etapa 2',
    description: 'Datos públicos del comercio, categoría y canales de contacto.',
    allowedRoles: ['OWNER', 'ADMIN'],
  },
  {
    id: 'sucursales',
    label: 'Sucursales y horarios',
    stage: 'Etapa 2',
    description: 'Alta y administración de sucursales con horarios de atención.',
    allowedRoles: ['OWNER', 'ADMIN'],
  },
  {
    id: 'equipo',
    label: 'Empleados y permisos',
    stage: 'Etapa 2',
    description: 'Alta de equipo y asignación de roles internos.',
    allowedRoles: ['OWNER', 'ADMIN'],
  },
  {
    id: 'publicidad',
    label: 'Publicidad',
    stage: 'Etapa 7',
    description: 'Campañas destacadas asignadas y métricas de impresiones y clics.',
    allowedRoles: ['OWNER', 'ADMIN'],
  },
  {
    id: 'suscripcion',
    label: 'Suscripción y facturación',
    stage: 'Etapa 7',
    description: 'Plan contratado, estado, período y límites.',
    allowedRoles: ['OWNER'],
  },
];

export function getMerchantModulesForRole(role: TenantRole | null): MerchantModuleItem[] {
  if (!role) {
    return MERCHANT_MODULES.slice(0, 1);
  }
  return MERCHANT_MODULES.filter((item) => item.allowedRoles.includes(role));
}
