// Supported currencies with their symbols and formatting info
export const CURRENCIES = [
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', locale: 'id-ID' },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', locale: 'ms-MY' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
];

export const getCurrency = (code) =>
  CURRENCIES.find((c) => c.code === code) || CURRENCIES.find((c) => c.code === 'USD');

/**
 * Format an amount with its currency symbol
 * @param {number} amount
 * @param {string} currencyCode - e.g. 'IDR', 'USD'
 * @returns {string} - e.g. 'Rp 10.000' or '$ 100.00'
 */
export const formatCurrency = (amount, currencyCode = 'USD') => {
  const currency = getCurrency(currencyCode);
  return `${currency.symbol} ${Number(amount).toLocaleString(currency.locale, {
    minimumFractionDigits: currencyCode === 'IDR' || currencyCode === 'JPY' ? 0 : 2,
    maximumFractionDigits: currencyCode === 'IDR' || currencyCode === 'JPY' ? 0 : 2,
  })}`;
};
