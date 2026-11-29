/**
 * Normaliza un número telefónico eliminando espacios, guiones y paréntesis.
 * No reemplaza la validación estricta en backend.
 */
export function normalizePhoneInput(rawPhone: string): string {
  return rawPhone.trim().replace(/[\s\-()]/g, '');
}

/**
 * Genera un slug URL-safe a partir de un nombre.
 * Quita acentos, pasa a minúsculas y reemplaza secuencias no alfanuméricas por guiones.
 */
export function slugify(input: string, maxLength = 80): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const limited = normalized.slice(0, Math.max(1, maxLength));
  return limited.replace(/-+$/g, '');
}
