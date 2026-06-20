import { describe, it, expect, vi, beforeEach } from 'vitest';
import { load } from './+page.server.js';
import { apiFetch, handleLoadError } from '$lib/api.js';

// Mock the $lib/api.js module to control responses and track calls
vi.mock('$lib/api.js', () => ({
  apiFetch: vi.fn(),
  handleLoadError: vi.fn()
}));

describe('dashboard loader', () => {
  let mockCookies;
  let mockFetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockCookies = {
      get: vi.fn(),
      set: vi.fn(),
      delete: vi.fn()
    };
    mockFetch = vi.fn();
  });

  it('returns data when apiFetch calls are successful', async () => {
    const mockSummary = { income: 100, expense: 50, saving: 50, net: 50 };
    const mockPockets = { data: [{ id: 'p1', name: 'Pocket 1' }] };
    const mockTransactions = { data: [{ id: 't1', amount: 10 }] };

    apiFetch.mockImplementation(async (url) => {
      if (url.includes('/summary')) return mockSummary;
      if (url.includes('/pockets')) return mockPockets;
      if (url.includes('/transactions')) return mockTransactions;
      return null;
    });

    const result = await load({ fetch: mockFetch, cookies: mockCookies });

    expect(result).toEqual({
      summary: mockSummary,
      pockets: mockPockets.data,
      recentTransactions: mockTransactions.data
    });
    expect(apiFetch).toHaveBeenCalledTimes(3);
  });

  it('delegates to handleLoadError when apiFetch throws an error', async () => {
    const fetchError = new Error('Database down');
    apiFetch.mockRejectedValueOnce(fetchError);

    const defaultData = {
      summary: { income: 0, expense: 0, saving: 0, net: 0 },
      pockets: [],
      recentTransactions: []
    };

    const expectedFallback = { ...defaultData, error: true };
    handleLoadError.mockReturnValueOnce(expectedFallback);

    const result = await load({ fetch: mockFetch, cookies: mockCookies });

    expect(handleLoadError).toHaveBeenCalledWith(fetchError, mockCookies, defaultData);
    expect(result).toEqual(expectedFallback);
  });
});
