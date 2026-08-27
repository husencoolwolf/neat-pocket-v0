import { apiFetch, handleLoadError } from '$lib/api.js';

/**
 * SvelteKit server-side load function for the transactions page.
 * Fetches transactions filtered by page, type, categories, subcategories, timeframe,
 * search, pockets, labels, currencies, and amount range.
 *
 * @param {object} event - The SvelteKit load event object
 * @param {URL} event.url - The current page URL containing query parameters
 * @param {import('@sveltejs/kit').Cookies} event.cookies - The SvelteKit cookies helper
 * @returns {Promise<{
 *   transactions: Array<any>,
 *   total: number,
 *   page: number,
 *   limit: number,
 *   startDate: string,
 *   endDate: string,
 *   search: string,
 *   categoryIds: string,
 *   subcategoryIds: string,
 *   category: string,
 *   pocketIds: string,
 *   labelIds: string,
 *   currencies: string,
 *   minAmount: string,
 *   maxAmount: string,
 *   categories: Array<any>,
 *   pockets: Array<any>,
 *   labels: Array<any>,
 *   paymentMethods: Array<any>
 * }>}
 */
export async function load({ url, cookies }) {
  try {
    const page = url.searchParams.get('page') || '1';
    const type = url.searchParams.get('type') || '';
    const category = url.searchParams.get('category') || '';
    const categoryIds = url.searchParams.get('categoryIds') || '';
    const subcategoryIds = url.searchParams.get('subcategoryIds') || '';
    const search = url.searchParams.get('search') || '';
    const pocketIds = url.searchParams.get('pocketIds') || '';
    const labelIds = url.searchParams.get('labelIds') || '';
    const currencies = url.searchParams.get('currencies') || '';
    const minAmount = url.searchParams.get('minAmount') || '';
    const maxAmount = url.searchParams.get('maxAmount') || '';

    // Default timeframe is current month if no timeframe parameter is explicitly provided
    let startDate = '';
    let endDate = '';
    const isExplicitAllTime = url.searchParams.get('timeframe') === 'all';
    const hasExplicitDates = url.searchParams.has('startDate') || url.searchParams.has('endDate');

    if (isExplicitAllTime) {
      startDate = '';
      endDate = '';
    } else if (hasExplicitDates) {
      startDate = url.searchParams.get('startDate') || '';
      endDate = url.searchParams.get('endDate') || '';
    } else {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      startDate = startOfMonth.toISOString();
      endDate = endOfMonth.toISOString();
    }

    const queryParams = new URLSearchParams({ page, limit: '15' });

    if (type) queryParams.set('type', type);
    if (category) queryParams.set('category', category);
    if (categoryIds) queryParams.set('categoryIds', categoryIds);
    if (subcategoryIds) queryParams.set('subcategoryIds', subcategoryIds);
    if (startDate) queryParams.set('startDate', startDate);
    if (endDate) queryParams.set('endDate', endDate);
    if (search) queryParams.set('search', search);
    if (pocketIds) queryParams.set('pocketIds', pocketIds);
    if (labelIds) queryParams.set('labelIds', labelIds);
    if (currencies) queryParams.set('currencies', currencies);
    if (minAmount) queryParams.set('minAmount', minAmount);
    if (maxAmount) queryParams.set('maxAmount', maxAmount);

    const [res, categoriesRes, pocketsRes, labelsRes, pmRes] = await Promise.all([
      apiFetch(`/api/transactions?${queryParams.toString()}`, {}, cookies),
      apiFetch('/api/categories', {}, cookies).catch(() => ({ data: [] })),
      apiFetch('/api/pockets', {}, cookies).catch(() => ({ data: [] })),
      apiFetch('/api/labels', {}, cookies).catch(() => ({ data: [] })),
      apiFetch('/api/payment-methods', {}, cookies).catch(() => ({ data: [] }))
    ]);

    return {
      transactions: res.data || [],
      total: res.total || 0,
      page: res.page || 1,
      limit: res.limit || 15,
      startDate,
      endDate,
      search,
      categoryIds,
      subcategoryIds,
      category,
      pocketIds,
      labelIds,
      currencies,
      minAmount,
      maxAmount,
      categories: categoriesRes.data || [],
      pockets: pocketsRes.data || [],
      labels: labelsRes.data || [],
      paymentMethods: pmRes.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, {
      transactions: [],
      total: 0,
      page: 1,
      limit: 15,
      startDate: '',
      endDate: '',
      search: '',
      categoryIds: '',
      subcategoryIds: '',
      category: '',
      pocketIds: '',
      labelIds: '',
      currencies: '',
      minAmount: '',
      maxAmount: '',
      categories: [],
      pockets: [],
      labels: [],
      paymentMethods: []
    });
  }
}
