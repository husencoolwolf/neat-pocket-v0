/**
 * Normalizes a phone number to standard international format (starting with country code 62).
 * 
 * - Removes all non-numeric characters.
 * - Converts a leading '0' to the Indonesian country code '62'.
 * - Handles null, undefined, and empty/whitespace strings by returning an empty string.
 * 
 * @param {string|null|undefined} phoneNumber - The phone number to normalize.
 * @returns {string} The normalized phone number, or an empty string if input is invalid/empty.
 */
export function normalizePhoneNumber(phoneNumber) {
  if (phoneNumber === null || phoneNumber === undefined) {
    return '';
  }

  // Convert to string and trim whitespace
  const rawInput = String(phoneNumber).trim();
  if (rawInput === '') {
    return '';
  }

  // Remove all non-digit characters (e.g., +, -, spaces)
  const cleaned = rawInput.replace(/\D/g, '');

  if (cleaned === '') {
    return '';
  }

  // If the number starts with '0', replace it with Indonesian country code '62'
  if (cleaned.startsWith('0')) {
    return '62' + cleaned.slice(1);
  }

  return cleaned;
}
