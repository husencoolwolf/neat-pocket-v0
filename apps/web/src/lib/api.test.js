import { describe, it, expect, vi } from 'vitest';
import { apiFetch, handleLoadError } from './api.js';

// Mock @sveltejs/kit redirect function to avoid environment issues and inspect arguments
vi.mock('@sveltejs/kit', () => ({
  redirect: vi.fn((status, location) => {
    const err = new Error(`Redirect to ${location} with status ${status}`);
    err.status = status;
    err.location = location;
    throw err;
  })
}));

describe('handleLoadError', () => {
  it('throws redirect if unauthorized (contains "Unauthorized")', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = new Error('Unauthorized: Missing token');
    
    expect(() => handleLoadError(error, mockCookies, { data: [] })).toThrow(/Redirect to \/login with status 307/);
    expect(mockCookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockCookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
  });

  it('throws redirect if unauthorized (contains "unauthorized" lowercase)', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = new Error('unauthorized access');
    
    expect(() => handleLoadError(error, mockCookies, { data: [] })).toThrow(/Redirect to \/login with status 307/);
    expect(mockCookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockCookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
  });

  it('throws redirect if unauthorized (contains "401")', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = new Error('Request failed with status 401');
    
    expect(() => handleLoadError(error, mockCookies, { data: [] })).toThrow(/Redirect to \/login with status 307/);
    expect(mockCookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockCookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
  });

  it('throws redirect if unauthorized (error.status === 401)', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = new Error('Database connection failed');
    error.status = 401;
    
    expect(() => handleLoadError(error, mockCookies, { data: [] })).toThrow(/Redirect to \/login with status 307/);
    expect(mockCookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockCookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
  });

  it('throws redirect if unauthorized (error.statusCode === 401)', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = { statusCode: 401, message: 'Custom error object' };
    
    expect(() => handleLoadError(error, mockCookies, { data: [] })).toThrow(/Redirect to \/login with status 307/);
    expect(mockCookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockCookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
  });

  it('returns defaultData if not unauthorized', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = new Error('Some database error');
    const defaultData = { pockets: [] };
    
    const result = handleLoadError(error, mockCookies, defaultData);
    expect(result).toEqual(defaultData);
    expect(mockCookies.delete).not.toHaveBeenCalled();
  });
});

describe('apiFetch environment routing', () => {
  it('uses absolute URL when running on the server (window is undefined)', async () => {
    const originalFetch = globalThis.fetch;
    const originalWindow = globalThis.window;
    
    // Simulate server context
    delete globalThis.window;
    
    const mockResponse = { ok: true, json: async () => ({ status: 'success' }) };
    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse);

    const result = await apiFetch('/api/auth/login', { method: 'POST', body: '{}' });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('http://localhost:3001/api/auth/login'),
      expect.objectContaining({ method: 'POST' })
    );
    expect(result).toEqual({ status: 'success' });

    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  });

  it('uses relative URL (proxy path) when running in browser (window is defined)', async () => {
    const originalFetch = globalThis.fetch;
    const originalWindow = globalThis.window;

    // Simulate browser context
    globalThis.window = {};

    const mockResponse = { ok: true, json: async () => ({ status: 'success' }) };
    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse);

    const result = await apiFetch('/api/auth/login', { method: 'POST', body: '{}' });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({ method: 'POST' })
    );
    expect(result).toEqual({ status: 'success' });

    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  });

  it('does not set Content-Type header when body is FormData', async () => {
    const originalFetch = globalThis.fetch;
    const originalWindow = globalThis.window;
    globalThis.window = {};

    const mockResponse = { ok: true, json: async () => ({ url: '/uploads/file.webp' }) };
    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse);

    const formData = new FormData();
    formData.append('file', new Blob(['test']), 'test.jpg');

    await apiFetch('/api/upload', { method: 'POST', body: formData });

    const fetchCall = globalThis.fetch.mock.calls[0];
    const fetchHeaders = fetchCall[1].headers;
    expect(fetchHeaders['Content-Type']).toBeUndefined();

    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  });
});
