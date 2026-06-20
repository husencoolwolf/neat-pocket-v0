import { describe, it, expect } from 'vitest';
import { normalizePhoneNumber } from './phone.js';

describe('Phone Number Normalization', () => {
  it('should normalize local Indonesian format starting with 0', () => {
    expect(normalizePhoneNumber('08123456789')).toBe('628123456789');
  });

  it('should normalize international format with leading plus', () => {
    expect(normalizePhoneNumber('+628123456789')).toBe('628123456789');
  });

  it('should normalize formatted numbers with spaces, dashes, and plus sign', () => {
    expect(normalizePhoneNumber('+62 812-3456-7890')).toBe('6281234567890');
  });

  it('should keep already normalized numbers as is', () => {
    expect(normalizePhoneNumber('628123456789')).toBe('628123456789');
  });

  it('should return empty string for null, undefined, and empty/whitespace values', () => {
    expect(normalizePhoneNumber(null)).toBe('');
    expect(normalizePhoneNumber(undefined)).toBe('');
    expect(normalizePhoneNumber('')).toBe('');
    expect(normalizePhoneNumber('   ')).toBe('');
  });
});
