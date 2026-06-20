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

  it('returns data when apiFetch calls are successful', async () => {
    const mockRes = {
      data: [{ id: 't1', amount: 200 }],
      total: 1,
      page: 1,
      limit: 20
    };

    apiFetch.mockResolvedValueOnce(mockRes);

    const mockUrl = new URL('http://localhost/transactions?page=1');
    const result = await load({ url: mockUrl, cookies: mockCookies });

    expect(result).toEqual({
      transactions: mockRes.data,
      total: mockRes.total,
      page: mockRes.page,
      limit: mockRes.limit
    });
    expect(apiFetch).toHaveBeenCalledWith('/api/transactions?page=1&limit=20', {}, mockCookies);
  });

  it('includes optional type and category filters', async () => {
    const mockRes = {
      data: [],
      total: 0,
      page: 1,
      limit: 20
    };

    apiFetch.mockResolvedValueOnce(mockRes);

    const mockUrl = new URL('http://localhost/transactions?page=2&type=expense&category=food');
    await load({ url: mockUrl, cookies: mockCookies });

    expect(apiFetch).toHaveBeenCalledWith('/api/transactions?page=2&limit=20&type=expense&category=food', {}, mockCookies);
  });

  it('delegates to handleLoadError when apiFetch throws an error', async () => {
    const fetchError = new Error('Unauthorized');
    apiFetch.mockRejectedValueOnce(fetchError);

    const defaultData = { transactions: [], total: 0, page: 1, limit: 20 };
    const expectedFallback = { ...defaultData, error: true };
    handleLoadError.mockReturnValueOnce(expectedFallback);

    const mockUrl = new URL('http://localhost/transactions');
    const result = await load({ url: mockUrl, cookies: mockCookies });

    expect(handleLoadError).toHaveBeenCalledWith(fetchError, mockCookies, defaultData);
    expect(result).toEqual(expectedFallback);
  });
});
