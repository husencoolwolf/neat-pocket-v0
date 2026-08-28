import { describe, it, expect } from 'vitest';
import { formatCurrency, formatCompactNumber, formatDateTimeLocal, formatDateTime } from './format.js';

describe('format.js utility functions', () => {
  describe('formatCurrency', () => {
    it('formats IDR numbers correctly by default', () => {
      const result = formatCurrency(50000);
      expect(result).toContain('50.000');
    });

    it('formats with custom currency codes', () => {
      const usdResult = formatCurrency(100, 'USD');
      expect(usdResult).toContain('100');
    });

    it('handles null, undefined, or NaN gracefully', () => {
      expect(formatCurrency(null)).toContain('0');
      expect(formatCurrency(undefined)).toContain('0');
      expect(formatCurrency(NaN)).toContain('0');
    });
  });

  describe('formatCompactNumber', () => {
    it('formats compact numbers properly', () => {
      expect(formatCompactNumber(0)).toBe('0');
      expect(formatCompactNumber(1500)).toBe('1.5 rb');
      expect(formatCompactNumber(2500000)).toBe('2.5 jt');
      expect(formatCompactNumber(1500000000)).toBe('1.5 M');
    });
  });

  describe('formatDateTimeLocal', () => {
    it('formats a Date object to YYYY-MM-DDTHH:mm string matching local timezone', () => {
      const d = new Date(2026, 7, 27, 14, 30, 0); // 27 August 2026 14:30
      const result = formatDateTimeLocal(d);
      expect(result).toBe('2026-08-27T14:30');
    });

    it('formats an ISO date string correctly', () => {
      const iso = new Date(2026, 4, 15, 9, 5, 0).toISOString();
      const result = formatDateTimeLocal(iso);
      expect(result).toBe('2026-05-15T09:05');
    });

    it('returns empty string for invalid date inputs', () => {
      expect(formatDateTimeLocal('invalid-date')).toBe('');
      expect(formatDateTimeLocal(NaN)).toBe('');
    });
  });

  describe('formatDateTime', () => {
    it('formats date and time in Indonesian locale', () => {
      const d = new Date(2026, 7, 27, 14, 30, 0);
      const result = formatDateTime(d);
      expect(result).toContain('2026');
      expect(result).toMatch(/14[:.]30/);
    });

    it('returns hyphen for empty or invalid date', () => {
      expect(formatDateTime(null)).toBe('-');
      expect(formatDateTime(undefined)).toBe('-');
      expect(formatDateTime('invalid-date')).toBe('-');
    });
  });
});
