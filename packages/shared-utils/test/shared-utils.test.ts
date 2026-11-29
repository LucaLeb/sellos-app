import { describe, expect, it } from 'vitest';
import { normalizePhoneInput, slugify } from '../src/index.js';

describe('@loyalty/shared-utils: normalizePhoneInput', () => {
  it('removes spaces, hyphens, parentheses, and surrounding whitespace', () => {
    expect(normalizePhoneInput(' +54 (297) 412-3456 ')).toBe('+542974123456');
    expect(normalizePhoneInput('\t+54 9 11 5555-1234\n')).toBe('+5491155551234');
    expect(normalizePhoneInput('(011) 4321 - 9876')).toBe('01143219876');
  });

  it('preserves already normalized E.164 phone numbers', () => {
    expect(normalizePhoneInput('+5492974001122')).toBe('+5492974001122');
    expect(normalizePhoneInput('+14155552671')).toBe('+14155552671');
  });

  it('handles empty and whitespace-only strings', () => {
    expect(normalizePhoneInput('')).toBe('');
    expect(normalizePhoneInput('   \t\n  ')).toBe('');
  });

  it('does not strip non-formatting characters such as letters or +', () => {
    expect(normalizePhoneInput('+54 abc-123')).toBe('+54abc123');
  });
});

describe('@loyalty/shared-utils: slugify', () => {
  it('normalizes accents, casing, spaces, and punctuation', () => {
    expect(slugify('Café del Sur')).toBe('cafe-del-sur');
    expect(slugify('  Panadería   Norte!! ')).toBe('panaderia-norte');
    expect(slugify('Súper Ñandú')).toBe('super-nandu');
  });

  it('removes leading/trailing dashes and collapses sequences', () => {
    expect(slugify('--Mi Comercio__2026--')).toBe('mi-comercio-2026');
  });

  it('trims to maxLength and never leaves a trailing dash', () => {
    expect(slugify('abcdefghij', 5)).toBe('abcde');
    expect(slugify('ab cd ef', 4)).toBe('ab-c');
    expect(slugify('...', 10)).toBe('');
  });
});
