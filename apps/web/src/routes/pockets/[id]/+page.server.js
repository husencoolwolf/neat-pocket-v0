import { apiFetch, handleLoadError } from '$lib/api.js';

/**
 * SvelteKit server-side load function for a specific pocket's details page.
 * Fetches the pocket details, its transactions/entries, and metadata (pockets, categories, labels, paymentMethods).
 * If any API request fails, it delegates handling to `handleLoadError` to either
 * redirect the user to login (if unauthorized) or return fallback empty data.
 *
 * @param {object} event - The SvelteKit load event object
 * @param {object} event.params - The route parameters containing the pocket ID
 * @param {string} event.params.id - The pocket ID
 * @param {import('@sveltejs/kit').Cookies} event.cookies - The SvelteKit cookies helper
 * @returns {Promise<{
 *   pocket: any,
 *   entries: Array<any>,
 *   pockets: Array<any>,
 *   categories: Array<any>,
 *   labels: Array<any>,
 *   paymentMethods: Array<any>
 * }>} The pocket details page data or default fallback structure
 */
export async function load({ params, cookies }) {
  const pocketId = params.id;
  try {
    const [pocket, entriesRes, pocketsRes, categoriesRes, labelsRes, paymentMethodsRes] = await Promise.all([
      apiFetch(`/api/pockets/${pocketId}`, {}, cookies),
      apiFetch(`/api/pockets/${pocketId}/entries`, {}, cookies),
      apiFetch('/api/pockets', {}, cookies).catch(() => ({ data: [] })),
      apiFetch('/api/categories', {}, cookies).catch(() => ({ data: [] })),
      apiFetch('/api/labels', {}, cookies).catch(() => ({ data: [] })),
      apiFetch('/api/payment-methods', {}, cookies).catch(() => ({ data: [] }))
    ]);

    return {
      pocket,
      entries: entriesRes?.data || [],
      pockets: pocketsRes?.data || [],
      categories: categoriesRes?.data || [],
      labels: labelsRes?.data || [],
      paymentMethods: paymentMethodsRes?.data || []
    };
  } catch (e) {
    console.error('Failed to load pocket details:', e);
    return handleLoadError(e, cookies, {
      pocket: null,
      entries: [],
      pockets: [],
      categories: [],
      labels: [],
      paymentMethods: []
    });
  }
}
