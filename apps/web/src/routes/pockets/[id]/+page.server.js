import { apiFetch, handleLoadError } from '$lib/api.js';

/**
 * SvelteKit server-side load function for a specific pocket's details page.
 * Fetches the pocket details and its transactions/entries from the API.
 * If any API request fails, it delegates handling to `handleLoadError` to either
 * redirect the user to login (if unauthorized) or return fallback empty data.
 *
 * @param {object} event - The SvelteKit load event object
 * @param {object} event.params - The route parameters containing the pocket ID
 * @param {string} event.params.id - The pocket ID
 * @param {import('@sveltejs/kit').Cookies} event.cookies - The SvelteKit cookies helper
 * @returns {Promise<{
 *   pocket: any,
 *   entries: Array<any>
 * }>} The pocket details page data or default fallback structure
 */
export async function load({ params, cookies }) {
  const pocketId = params.id;
  try {
    const pocket = await apiFetch(`/api/pockets/${pocketId}`, {}, cookies);
    const entries = await apiFetch(`/api/pockets/${pocketId}/entries`, {}, cookies);

    return {
      pocket,
      entries: entries.data || []
    };
  } catch (e) {
    console.error('Failed to load pocket details:', e);
    return handleLoadError(e, cookies, { pocket: null, entries: [] });
  }
}

