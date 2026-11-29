import { randomBytes } from 'node:crypto';
import { slugify } from '@loyalty/shared-utils';

export function buildTenantSlugCandidates(
  input: string,
  count = 5,
): string[] {
  const base = slugify(input, 70) || 'comercio';
  const candidates = [base];
  for (let attempt = 1; attempt < count; attempt += 1) {
    candidates.push(`${base}-${randomBytes(3).toString('hex')}`);
  }
  return candidates;
}

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}
