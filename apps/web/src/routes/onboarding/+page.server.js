import { apiFetch } from '$lib/api.js';
import { redirect, fail } from '@sveltejs/kit';

export async function load({ cookies }) {
  const token = cookies.get('accessToken');
  if (!token) {
    throw redirect(303, '/login');
  }

  try {
    const me = await apiFetch('/api/auth/me', {}, cookies);
    if (me?.isOnboarded) {
      throw redirect(303, '/dashboard');
    }
    return {
      user: me
    };
  } catch (err) {
    if (err.status === 303 || err.location) {
      throw err;
    }
    return {
      user: { defaultCurrency: 'IDR' }
    };
  }
}

export const actions = {
  default: async ({ request, cookies }) => {
    const data = await request.formData();
    const defaultCurrency = (data.get('defaultCurrency') || 'IDR').toString().trim().toUpperCase();
    const initialBalanceRaw = data.get('initialBalance');
    const initialBalance = parseFloat(initialBalanceRaw) || 0;

    try {
      await apiFetch('/api/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          defaultCurrency,
          initialBalance
        })
      }, cookies);
    } catch (err) {
      return fail(400, {
        defaultCurrency,
        initialBalance,
        error: err.message || 'Gagal menyimpan data onboarding. Silakan coba lagi.'
      });
    }

    throw redirect(303, '/dashboard');
  }
};
