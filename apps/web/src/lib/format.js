/**
 * Formats a numeric amount with the specified ISO 4217 currency code.
 * Falls back strictly to 'IDR' (Indonesian Rupiah) if currency is omitted or invalid.
 *
 * @param {number|null|undefined} amount - The numeric monetary value.
 * @param {string} [currency='IDR'] - ISO currency code (e.g. 'IDR', 'USD', 'EUR', 'SGD').
 * @returns {string} Formatted localized currency string.
 */
export function formatCurrency(amount, currency = 'IDR') {
  const numericAmount = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  const safeCurrency = (currency && typeof currency === 'string' && currency.trim())
    ? currency.trim().toUpperCase()
    : 'IDR';

  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(numericAmount);
  } catch (err) {
    // Fallback if browser does not support the specific currency code
    return `${safeCurrency} ${numericAmount.toLocaleString('id-ID')}`;
  }
}

/**
 * Formats large numeric amounts compactly for chart axes (e.g. 65 rb, 130 rb, 1.5 jt, 2.5 M).
 *
 * @param {number} num - The number to format.
 * @returns {string} Short formatted currency string.
 */
export function formatCompactNumber(num) {
  if (num === 0) return '0';
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    const val = (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '');
    return `${val} M`;
  }
  if (abs >= 1_000_000) {
    const val = (num / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${val} jt`;
  }
  if (abs >= 1_000) {
    const val = (num / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${val} rb`;
  }
  return num.toLocaleString('id-ID');
}
