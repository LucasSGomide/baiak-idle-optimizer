import { describe, expect, it } from 'vitest';

import { formatDecimal } from './number.util';

describe('formatDecimal', () => {
  it('caps fraction digits at two', () => {
    expect(formatDecimal(12_345.6789)).toBe('12,345.68');
  });

  it('is the fix for the three digits toLocaleString lets through by default', () => {
    expect((12_345.6789).toLocaleString('en-US')).toBe('12,345.679');
    expect(formatDecimal(12_345.6789)).not.toBe((12_345.6789).toLocaleString('en-US'));
  });

  it('drops trailing zeros so a whole number stays whole', () => {
    expect(formatDecimal(1500)).toBe('1,500');
    expect(formatDecimal(1500.5)).toBe('1,500.5');
  });

  it('groups thousands', () => {
    expect(formatDecimal(1_234_567)).toBe('1,234,567');
  });

  it('keeps the sign', () => {
    expect(formatDecimal(-42.129)).toBe('-42.13');
  });

  it('takes a tighter cap when a caller wants whole numbers', () => {
    expect(formatDecimal(99.9, 0)).toBe('100');
  });
});
