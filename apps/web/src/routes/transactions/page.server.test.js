import { describe, it, expect, vi, beforeEach } from 'vitest';
import { load } from './+page.server.js';
import { apiFetch, handleLoadError } from '$lib/api.js';

// Mock the $lib/api.js module to control responses and track calls
vi.mock('$lib/api.js', () => ({
  apiFetch: vi.fn(),
  handleLoadError: vi.fn()
}));

describe('transactions loader', () => {
  let mockCookies;

  beforeEach(() => {
    vi.clearAllMocks();
    mockCookies = {
      get: vi.fn(),
      set: vi.fn(),
      delete: vi.fn()
    };
  });

  it('defaults timeframe to current month when no dates are provided', async () => {
    const mockTxRes = {
      data: [{ id: 't1', amount: 200 }],
      total: 1,
      page: 1,
      limit: 15
    };
    const mockCatRes = {
      data: [{ _id: 'c1', name: 'Makan' }]
    };

    apiFetch.mockImplementation(async (url) => {
      if (url.includes('/api/transactions')) return mockTxRes;
      if (url.includes('/api/categories')) return mockCatRes;
      if (url.includes('/api/pockets')) return { data: [{ _id: 'p1', name: 'Dompet' }] };
      if (url.includes('/api/labels')) return { data: [{ _id: 'l1', name: 'Makan' }] };
      if (url.includes('/api/payment-methods')) return { data: [{ _id: 'pm1', name: 'Cash' }] };
      return { data: [] };
    });

    const mockUrl = new URL('http://localhost/transactions?page=1');
    const result = await load({ url: mockUrl, cookies: mockCookies });

    const now = new Date();
    const expectedStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
    const expectedEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString();

    expect(result.startDate).toBe(expectedStart);
    expect(result.endDate).toBe(expectedEnd);
    expect(result.transactions).toEqual(mockTxRes.data);
    expect(apiFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/transactions?page=1&limit=15&startDate='),
      {},
      mockCookies
    );
  });

  it('supports explicit timeframe=all to clear date bounds', async () => {
    const mockTxRes = {
      data: [],
      total: 0,
      page: 1,
      limit: 15
    };

    apiFetch.mockImplementation(async (url) => {
      if (url.includes('/api/transactions')) return mockTxRes;
      if (url.includes('/api/categories')) return { data: [] };
      if (url.includes('/api/pockets')) return { data: [] };
      if (url.includes('/api/labels')) return { data: [] };
      if (url.includes('/api/payment-methods')) return { data: [] };
      return { data: [] };
    });

    const mockUrl = new URL('http://localhost/transactions?page=1&timeframe=all');
    const result = await load({ url: mockUrl, cookies: mockCookies });

    expect(result.startDate).toBe('');
    expect(result.endDate).toBe('');
    expect(apiFetch).toHaveBeenCalledWith('/api/transactions?page=1&limit=15', {}, mockCookies);
  });

  it('includes optional type, categoryIds, subcategoryIds, timeframe, and advanced filters', async () => {
    const mockRes = {
      data: [],
      total: 0,
      page: 1,
      limit: 15
    };

    apiFetch.mockImplementation(async (url) => {
      if (url.includes('/api/transactions')) return mockRes;
      if (url.includes('/api/categories')) return { data: [] };
      if (url.includes('/api/pockets')) return { data: [] };
      if (url.includes('/api/labels')) return { data: [] };
      if (url.includes('/api/payment-methods')) return { data: [] };
      return { data: [] };
    });

    const mockUrl = new URL('http://localhost/transactions?page=2&type=expense&categoryIds=c1,c2&subcategoryIds=s1&startDate=2025-01-01&endDate=2025-01-31&search=dinner&pocketIds=p1,p2&minAmount=10000');
    const result = await load({ url: mockUrl, cookies: mockCookies });

    expect(result.startDate).toBe('2025-01-01');
    expect(result.endDate).toBe('2025-01-31');
    expect(result.search).toBe('dinner');
    expect(result.categoryIds).toBe('c1,c2');
    expect(result.subcategoryIds).toBe('s1');
    expect(result.pocketIds).toBe('p1,p2');
    expect(result.minAmount).toBe('10000');
    expect(apiFetch).toHaveBeenCalledWith('/api/transactions?page=2&limit=15&type=expense&categoryIds=c1%2Cc2&subcategoryIds=s1&startDate=2025-01-01&endDate=2025-01-31&search=dinner&pocketIds=p1%2Cp2&minAmount=10000', {}, mockCookies);
  });

  it('delegates to handleLoadError when apiFetch throws an error', async () => {
    const fetchError = new Error('Unauthorized');
    apiFetch.mockRejectedValueOnce(fetchError);

    const defaultData = {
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
    };
    const expectedFallback = { ...defaultData, error: true };
    handleLoadError.mockReturnValueOnce(expectedFallback);

    const mockUrl = new URL('http://localhost/transactions');
    const result = await load({ url: mockUrl, cookies: mockCookies });

    expect(handleLoadError).toHaveBeenCalledWith(fetchError, mockCookies, defaultData);
    expect(result).toEqual(expectedFallback);
  });
});
