import { describe, it, expect, vi, beforeEach } from 'vitest';
import { load } from './+page.server.js';
import { apiFetch, handleLoadError } from '$lib/api.js';

// Mock the $lib/api.js module to control responses and track calls
vi.mock('$lib/api.js', () => ({
  apiFetch: vi.fn(),
  handleLoadError: vi.fn()
}));

describe('pockets loader', () => {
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
    const mockPockets = { data: [{ id: 'p1', name: 'Pocket 1' }] };

    apiFetch.mockResolvedValueOnce(mockPockets);

    const result = await load({ cookies: mockCookies });

    expect(result).toEqual({
      pockets: mockPockets.data
    });
    expect(apiFetch).toHaveBeenCalledWith('/api/pockets', {}, mockCookies);
  });

  it('delegates to handleLoadError when apiFetch throws an error', async () => {
    const fetchError = new Error('Unauthorized');
    apiFetch.mockRejectedValueOnce(fetchError);

    const defaultData = { pockets: [] };
    const expectedFallback = { ...defaultData, error: true };
    handleLoadError.mockReturnValueOnce(expectedFallback);

    const result = await load({ cookies: mockCookies });

    expect(handleLoadError).toHaveBeenCalledWith(fetchError, mockCookies, defaultData);
    expect(result).toEqual(expectedFallback);
  });
});
