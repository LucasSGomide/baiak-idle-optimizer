/**
 * One rounding rule for every number the app prints.
 *
 * `value.toLocaleString('en-US')` with no options lets **three** fraction digits through, which is
 * how an effective-HP average rendered as `12,345.679` — a precision the API never claimed. Two is
 * the cap, and trailing zeros are dropped: a whole number stays whole.
 *
 * Display formatting only (non-negotiable 9). These choose how a number looks, never what it is.
 */

export const MAX_FRACTION_DIGITS = 2;

export function formatDecimal(
  value: number,
  maximumFractionDigits: number = MAX_FRACTION_DIGITS,
): string {
  return value.toLocaleString('en-US', { maximumFractionDigits });
}
