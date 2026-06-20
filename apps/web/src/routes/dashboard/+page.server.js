import { apiFetch, handleLoadError } from '$lib/api.js';

export async function load({ fetch, cookies }) {
  const defaultData = {
    summary: { income: 0, expense: 0, saving: 0, net: 0 },
    pockets: [],
    recentTransactions: [],
    labels: [],
    paymentMethods: []
  };

  try {
    const summary = await apiFetch('/api/transactions/summary', {}, cookies);
    const pockets = await apiFetch('/api/pockets', {}, cookies);
    const transactions = await apiFetch('/api/transactions?limit=5', {}, cookies);
    const labelsRes = await apiFetch('/api/labels', {}, cookies).catch(() => ({ data: [] }));
    const pmRes = await apiFetch('/api/payment-methods', {}, cookies).catch(() => ({ data: [] }));

    return {
      summary,
      pockets: pockets.data || [],
      recentTransactions: transactions.data || [],
      labels: labelsRes.data || [],
      paymentMethods: pmRes.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, defaultData);
  }
}
