import { apiFetch, handleLoadError } from '$lib/api.js';

export async function load({ cookies }) {
  try {
    const res = await apiFetch('/api/labels', {}, cookies);
    return {
      labels: res.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, { labels: [] });
  }
}
