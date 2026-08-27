import { apiFetch } from '$lib/api.js';
import { redirect, fail } from '@sveltejs/kit';

export const actions = {
  register: async ({ request, cookies }) => {
    const data = await request.formData();
    const name = data.get('name');
    const email = data.get('email');
    const password = data.get('password');

    if (!name || !email || !password) {
      return fail(400, { name, email, missing: true });
    }

    if (password.length < 8) {
      return fail(400, { name, email, error: 'Password must be at least 8 characters long' });
    }

    try {
      const result = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      });

      // Set HttpOnly Cookies
      cookies.set('accessToken', result.accessToken, {
        path: '/',
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        maxAge: 15 * 60
      });

      cookies.set('refreshToken', result.refreshToken, {
        path: '/',
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60
      });

    } catch (err) {
      return fail(400, { name, email, error: err.message });
    }

    throw redirect(303, '/onboarding');
  }
};
