import { apiFetch, handleLoadError } from '$lib/api.js';

export async function load({ cookies }) {
  try {
    const res = await apiFetch('/api/payment-methods', {}, cookies);
    return {
      paymentMethods: res.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, { paymentMethods: [] });
  }
}
