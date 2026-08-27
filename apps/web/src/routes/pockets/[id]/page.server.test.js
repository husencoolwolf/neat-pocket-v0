import { describe, it, expect, vi, beforeEach } from 'vitest';
import { load } from './+page.server.js';
import { apiFetch, handleLoadError } from '$lib/api.js';

// Mock the $lib/api.js module to control responses and track calls
vi.mock('$lib/api.js', () => ({
  apiFetch: vi.fn(),
  handleLoadError: vi.fn()
}));

describe('pocket details loader', () => {
  let mockCookies;

  beforeEach(() => {
    vi.clearAllMocks();
    mockCookies = {
      get: vi.fn(),
      set: vi.fn(),
      delete: vi.fn()
    };
  });

  it('returns data when apiFetch calls are successful', async () => {
    const mockPocket = { id: 'p1', name: 'Pocket 1', balance: 100 };
    const mockEntries = { data: [{ id: 'e1', amount: 50 }] };

    apiFetch.mockImplementation(async (url) => {
      if (url.includes('/entries')) return mockEntries;
      if (url === '/api/pockets/p1') return mockPocket;
      return { data: [] };
    });

    const result = await load({ params: { id: 'p1' }, cookies: mockCookies });

    expect(result).toEqual({
      pocket: mockPocket,
      entries: mockEntries.data,
      pockets: [],
      categories: [],
      labels: [],
      paymentMethods: []
    });
    expect(apiFetch).toHaveBeenCalledTimes(6);
  });

  it('delegates to handleLoadError when apiFetch throws an error', async () => {
    const fetchError = new Error('Unauthorized');
    apiFetch.mockRejectedValueOnce(fetchError);

    const defaultData = {
      pocket: null,
      entries: [],
      pockets: [],
      categories: [],
      labels: [],
      paymentMethods: []
    };
    const expectedFallback = { ...defaultData, error: true };
    handleLoadError.mockReturnValueOnce(expectedFallback);

    const result = await load({ params: { id: 'p1' }, cookies: mockCookies });

    expect(handleLoadError).toHaveBeenCalledWith(fetchError, mockCookies, defaultData);
    expect(result).toEqual(expectedFallback);
  });
});
