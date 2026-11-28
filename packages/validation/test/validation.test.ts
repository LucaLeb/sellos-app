import { describe, expect, it } from 'vitest';
import { PHONE_E164_REGEX, isValidE164Phone } from '../src/index.js';

describe('@loyalty/validation: E.164 phone validation', () => {
  it('exports the expected E.164 regex pattern', () => {
    expect(PHONE_E164_REGEX).toBeInstanceOf(RegExp);
    expect(PHONE_E164_REGEX.source).toBe('^\\+[1-9]\\d{7,14}$');
  });

  it('accepts valid E.164 phone numbers across allowed length bounds (8 to 15 digits)', () => {
    expect(isValidE164Phone('+12345678')).toBe(true); // 8 digits (min)
    expect(isValidE164Phone('+123456789012345')).toBe(true); // 15 digits (max)
    expect(isValidE164Phone('+5492974001122')).toBe(true);
    expect(isValidE164Phone('+14155552671')).toBe(true);
  });

  it('trims leading and trailing whitespace before validating', () => {
    expect(isValidE164Phone('  +5492974001122\t\n ')).toBe(true);
  });

  it('rejects malformed, out-of-range, or unnormalized phone numbers', () => {
    expect(isValidE164Phone('')).toBe(false);
    expect(isValidE164Phone('   ')).toBe(false);
    expect(isValidE164Phone('+')).toBe(false);
    expect(isValidE164Phone('5492974001122')).toBe(false); // missing +
    expect(isValidE164Phone('+012345678')).toBe(false); // leading 0 country code
    expect(isValidE164Phone('+1234567')).toBe(false); // too short (7 digits)
    expect(isValidE164Phone('+1234567890123456')).toBe(false); // too long (16 digits)
    expect(isValidE164Phone('+54 9 297 4001122')).toBe(false); // internal spaces
    expect(isValidE164Phone('+54-9297-4001122')).toBe(false); // hyphens
    expect(isValidE164Phone('+54abc12345')).toBe(false); // non-digits
  });
});
