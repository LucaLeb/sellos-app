/**
 * Punto de entrada de esquemas de validación compartidos.
 * Los esquemas concretos (ej. Zod) se incorporarán junto con los módulos de autenticación y dominio.
 */
export const PHONE_E164_REGEX = /^\+[1-9]\d{7,14}$/;

export function isValidE164Phone(phone: string): boolean {
  return PHONE_E164_REGEX.test(phone.trim());
}
