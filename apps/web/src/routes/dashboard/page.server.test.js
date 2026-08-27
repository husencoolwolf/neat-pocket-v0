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
    const mockLabels = { data: [{ id: 'l1', name: 'Label 1' }] };
    const mockPm = { data: [{ id: 'pm1', name: 'Cash' }] };
    const mockCategories = { data: [{ id: 'c1', name: 'Makan', type: 'expense' }] };

    apiFetch.mockImplementation(async (url) => {
      if (url.includes('/summary')) return mockSummary;
      if (url.includes('/pockets')) return mockPockets;
      if (url.includes('/transactions')) return mockTransactions;
      if (url.includes('/labels')) return mockLabels;
      if (url.includes('/payment-methods')) return mockPm;
      if (url.includes('/categories')) return mockCategories;
      return null;
    });

    const result = await load({ fetch: mockFetch, cookies: mockCookies });

    expect(result).toEqual({
      summary: mockSummary,
      totalPocketBalance: 0,
      pockets: mockPockets.data,
      recentTransactions: mockTransactions.data,
      labels: mockLabels.data,
      paymentMethods: mockPm.data,
      categories: mockCategories.data
    });
    expect(apiFetch).toHaveBeenCalledTimes(6);
  });

  it('delegates to handleLoadError when apiFetch throws an error', async () => {
    const fetchError = new Error('Database down');
    apiFetch.mockRejectedValueOnce(fetchError);

    const defaultData = {
      summary: { income: 0, expense: 0, saving: 0, net: 0 },
      pockets: [],
      recentTransactions: [],
      labels: [],
      paymentMethods: [],
      categories: []
    };

    const expectedFallback = { ...defaultData, error: true };
    handleLoadError.mockReturnValueOnce(expectedFallback);

    const result = await load({ fetch: mockFetch, cookies: mockCookies });

    expect(handleLoadError).toHaveBeenCalledWith(fetchError, mockCookies, defaultData);
    expect(result).toEqual(expectedFallback);
  });
});
