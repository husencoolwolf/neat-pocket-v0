import { apiFetch } from '$lib/api.js';
import { redirect } from '@sveltejs/kit';

/**
 * SvelteKit Layout Server Loader.
 * Fetches the authenticated user profile details from the backend and enforces onboarding route guard.
 * @param {object} context - SvelteKit server load context.
 * @returns {Promise<object>} Layout data containing user profile details.
 */
export async function load({ locals, cookies, url }) {
  if (!locals.user) {
    return {
      user: null
    };
  }

  try {
    const userProfile = await apiFetch('/api/auth/me', {}, cookies);
    const user = {
      id: locals.user.id,
      ...userProfile
    };

    const pathname = url.pathname;
    const isAuthRoute = pathname === '/login' || pathname === '/register' || pathname.startsWith('/api');

    if (userProfile && userProfile.isOnboarded === false) {
      if (pathname !== '/onboarding' && !isAuthRoute) {
        throw redirect(303, '/onboarding');
      }
    } else if (userProfile && userProfile.isOnboarded === true) {
      if (pathname === '/onboarding') {
        throw redirect(303, '/dashboard');
      }
    }

    return {
      user
    };
  } catch (err) {
    if (err.status === 303 || err.location) {
      throw err;
    }
    console.error('Failed to fetch user profile in layout:', err.message);
    return {
      user: {
        id: locals.user.id
      }
    };
  }
}

