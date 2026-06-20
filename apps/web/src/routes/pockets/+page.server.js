import { apiFetch, handleLoadError } from '$lib/api.js';

/**
 * SvelteKit server-side load function for the pockets list page.
 * Fetches the user's pockets from the API.
 * If any API request fails, it delegates handling to `handleLoadError` to either
 * redirect the user to login (if unauthorized) or return fallback empty data.
 *
 * @param {object} event - The SvelteKit load event object
 * @param {import('@sveltejs/kit').Cookies} event.cookies - The SvelteKit cookies helper
 * @returns {Promise<{
 *   pockets: Array<any>
 * }>} The pockets list page data or default fallback structure
 */
export async function load({ cookies }) {
  try {
    const res = await apiFetch('/api/pockets', {}, cookies);
    return {
      pockets: res.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, { pockets: [] });
  }
}

