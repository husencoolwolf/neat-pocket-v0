import { apiFetch } from '$lib/api.js';
import { redirect, fail } from '@sveltejs/kit';

export const actions = {
  login: async ({ request, cookies }) => {
    const data = await request.formData();
    const email = data.get('email');
    const password = data.get('password');

    if (!email || !password) {
      return fail(400, { email, missing: true });
    }

    try {
      const result = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });

      // Set HttpOnly Cookies
      cookies.set('accessToken', result.accessToken, {
        path: '/',
        httpOnly: true,
        secure: false, // set true in production
        sameSite: 'lax',
        maxAge: 15 * 60 // 15 mins
      });

      cookies.set('refreshToken', result.refreshToken, {
        path: '/',
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 // 30 days
      });

    } catch (err) {
      return fail(400, { email, error: err.message });
    }

    throw redirect(303, '/dashboard');
  },

  logout: async ({ cookies }) => {
    cookies.delete('accessToken', { path: '/' });
    cookies.delete('refreshToken', { path: '/' });
    throw redirect(303, '/login');
  }
};
