/**
 * Normaliza un número telefónico eliminando espacios, guiones y paréntesis.
 * No reemplaza la validación estricta en backend.
 */
export function normalizePhoneInput(rawPhone: string): string {
  return rawPhone.trim().replace(/[\s\-()]/g, '');
}
