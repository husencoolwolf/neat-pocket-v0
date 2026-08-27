import { apiFetch, handleLoadError } from '$lib/api.js';

/**
 * Server-side load function for the dashboard page.
 * Aggregates summary stats, pockets, recent transactions, labels, payment methods, and categories.
 *
 * @param {object} event - SvelteKit load event.
 * @param {Function} event.fetch - Custom fetch function provided by SvelteKit.
 * @param {import('@sveltejs/kit').Cookies} event.cookies - Cookies helper.
 * @returns {Promise<Object>} Dashboard page data object.
 */
export async function load({ fetch, cookies }) {
  const defaultData = {
    summary: { income: 0, expense: 0, saving: 0, net: 0 },
    pockets: [],
    recentTransactions: [],
    labels: [],
    paymentMethods: [],
    categories: []
  };

  try {
    const summary = await apiFetch('/api/transactions/summary', {}, cookies);
    const pockets = await apiFetch('/api/pockets', {}, cookies);
    const transactions = await apiFetch('/api/transactions?limit=5', {}, cookies);
    const labelsRes = await apiFetch('/api/labels', {}, cookies).catch(() => ({ data: [] }));
    const pmRes = await apiFetch('/api/payment-methods', {}, cookies).catch(() => ({ data: [] }));
    const categoriesRes = await apiFetch('/api/categories', {}, cookies).catch(() => ({ data: [] }));

    const pocketsList = pockets.data || [];
    const totalPocketBalance = pocketsList.reduce((sum, p) => sum + (p.currentBalance || 0), 0);

    return {
      summary,
      totalPocketBalance,
      pockets: pocketsList,
      recentTransactions: transactions.data || [],
      labels: labelsRes.data || [],
      paymentMethods: pmRes.data || [],
      categories: categoriesRes.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, defaultData);
  }
}

