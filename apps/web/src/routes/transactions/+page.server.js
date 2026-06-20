import { apiFetch, handleLoadError } from '$lib/api.js';

/**
 * SvelteKit server-side load function for the transactions page.
 * Fetches transactions filtered by page, type, and category from the API.
 * If any API request fails, it delegates handling to `handleLoadError` to either
 * redirect the user to login (if unauthorized) or return fallback empty data.
 *
 * @param {object} event - The SvelteKit load event object
 * @param {URL} event.url - The current page URL containing query parameters
 * @param {import('@sveltejs/kit').Cookies} event.cookies - The SvelteKit cookies helper
 * @returns {Promise<{
 *   transactions: Array<any>,
 *   total: number,
 *   page: number,
 *   limit: number
 * }>} The transactions page data or default fallback structure
 */
export async function load({ url, cookies }) {
  try {
    const page = url.searchParams.get('page') || '1';
    const type = url.searchParams.get('type') || '';
    const category = url.searchParams.get('category') || '';
    const queryParams = new URLSearchParams({ page, limit: '20' });

    if (type) queryParams.set('type', type);
    if (category) queryParams.set('category', category);

    const res = await apiFetch(`/api/transactions?${queryParams.toString()}`, {}, cookies);
    return {
      transactions: res.data || [],
      total: res.total || 0,
      page: res.page || 1,
      limit: res.limit || 20
    };
  } catch (e) {
    return handleLoadError(e, cookies, { transactions: [], total: 0, page: 1, limit: 20 });
  }
}

