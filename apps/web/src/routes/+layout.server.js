import { apiFetch } from '$lib/api.js';

/**
 * SvelteKit Layout Server Loader.
 * Fetches the authenticated user profile details from the backend.
 * @param {object} context - SvelteKit server load context.
 * @returns {Promise<object>} Layout data containing user profile details.
 */
export async function load({ locals, cookies }) {
  if (!locals.user) {
    return {
      user: null
    };
  }

  try {
    const userProfile = await apiFetch('/api/auth/me', {}, cookies);
    return {
      user: {
        id: locals.user.id,
        ...userProfile
      }
    };
  } catch (err) {
    console.error('Failed to fetch user profile in layout:', err.message);
    return {
      user: {
        id: locals.user.id
      }
    };
  }
}
