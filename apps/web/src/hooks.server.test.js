import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handle } from './hooks.server.js';
import { redirect } from '@sveltejs/kit';

// Mock @sveltejs/kit redirect function
vi.mock('@sveltejs/kit', () => ({
  redirect: vi.fn((status, location) => {
    const err = new Error(`Redirect to ${location} with status ${status}`);
    err.status = status;
    err.location = location;
    throw err;
  })
}));

// Mock PUBLIC_API_URL
vi.mock('$env/static/public', () => ({
  PUBLIC_API_URL: 'http://localhost:3001'
}));

/**
 * Creates a mocked JWT structure with base64 encoded payload.
 * @param {string} userId - The user ID to include in the payload.
 * @param {number} expSecondsFromNow - Seconds until token expiration.
 * @returns {string} The mock JWT token.
 */
function createFakeJwt(userId, expSecondsFromNow) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64');
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      exp: Math.floor(Date.now() / 1000) + expSecondsFromNow
    })
  ).toString('base64');
  const signature = 'fakeSignature';
  return `${header}.${payload}.${signature}`;
}

describe('hooks.server.js handle()', () => {
  let mockEvent;
  let mockResolve;

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();

    mockResolve = vi.fn().mockResolvedValue(new Response('OK'));
    mockEvent = {
      url: new URL('http://localhost:3210/dashboard'),
      locals: {},
      cookies: {
        get: vi.fn(),
        set: vi.fn(),
        delete: vi.fn()
      }
    };
  });

  it('sets user context if access token is valid and not expired', async () => {
    const validToken = createFakeJwt('user-123', 600); // 10 mins lifetime
    mockEvent.cookies.get.mockImplementation((name) => {
      if (name === 'accessToken') return validToken;
      return null;
    });

    await handle({ event: mockEvent, resolve: mockResolve });

    expect(mockEvent.locals.user).toEqual({ id: 'user-123' });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockResolve).toHaveBeenCalledWith(mockEvent);
  });

  it('attempts to refresh tokens if access token is expired and refresh token is present', async () => {
    const expiredToken = createFakeJwt('user-123', -10); // Expired 10s ago
    const refreshToken = 'valid-refresh-token';

    mockEvent.cookies.get.mockImplementation((name) => {
      if (name === 'accessToken') return expiredToken;
      if (name === 'refreshToken') return refreshToken;
      return null;
    });

    const newAccessToken = createFakeJwt('user-123', 600);
    const newRefreshToken = 'new-refresh-token';

    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
      })
    });

    await handle({ event: mockEvent, resolve: mockResolve });

    // Should fetch from refresh endpoint
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:3001/api/auth/refresh',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      })
    );

    // Should set new cookies
    expect(mockEvent.cookies.set).toHaveBeenCalledWith('accessToken', newAccessToken, expect.any(Object));
    expect(mockEvent.cookies.set).toHaveBeenCalledWith('refreshToken', newRefreshToken, expect.any(Object));

    // Should populate user in event.locals
    expect(mockEvent.locals.user).toEqual({ id: 'user-123' });
  });

  it('clears cookies and sets user to null if refresh fails', async () => {
    const expiredToken = createFakeJwt('user-123', -10);
    const refreshToken = 'invalid-refresh-token';

    mockEvent.cookies.get.mockImplementation((name) => {
      if (name === 'accessToken') return expiredToken;
      if (name === 'refreshToken') return refreshToken;
      return null;
    });

    global.fetch.mockResolvedValue({
      ok: false,
      status: 400
    });

    // Accessing /dashboard while unauthenticated should redirect to /login
    await expect(handle({ event: mockEvent, resolve: mockResolve })).rejects.toThrow(
      /Redirect to \/login with status 307/
    );

    expect(mockEvent.cookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockEvent.cookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
    expect(mockEvent.locals.user).toBeNull();
  });

  it('clears cookies if access token is expired and refresh token is missing', async () => {
    const expiredToken = createFakeJwt('user-123', -10);
    mockEvent.cookies.get.mockImplementation((name) => {
      if (name === 'accessToken') return expiredToken;
      return null;
    });

    await expect(handle({ event: mockEvent, resolve: mockResolve })).rejects.toThrow(
      /Redirect to \/login with status 307/
    );

    expect(mockEvent.cookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockEvent.cookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
    expect(mockEvent.locals.user).toBeNull();
  });

  describe('Route Guards', () => {
    it('redirects unauthenticated user to /login for protected routes', async () => {
      mockEvent.url = new URL('http://localhost:3210/dashboard');
      mockEvent.cookies.get.mockReturnValue(null);

      await expect(handle({ event: mockEvent, resolve: mockResolve })).rejects.toThrow(
        /Redirect to \/login with status 307/
      );
    });

    it('does NOT redirect unauthenticated user for root route (/)', async () => {
      mockEvent.url = new URL('http://localhost:3210/');
      mockEvent.cookies.get.mockReturnValue(null);

      await handle({ event: mockEvent, resolve: mockResolve });
      expect(mockResolve).toHaveBeenCalledWith(mockEvent);
    });

    it('does NOT redirect unauthenticated user for auth routes (/login, /register)', async () => {
      mockEvent.url = new URL('http://localhost:3210/login');
      mockEvent.cookies.get.mockReturnValue(null);

      await handle({ event: mockEvent, resolve: mockResolve });

      mockEvent.url = new URL('http://localhost:3210/register');
      await handle({ event: mockEvent, resolve: mockResolve });

      expect(mockResolve).toHaveBeenCalledTimes(2);
    });

    it('does NOT redirect unauthenticated user for API routes (/api/*)', async () => {
      mockEvent.url = new URL('http://localhost:3210/api/pockets');
      mockEvent.cookies.get.mockReturnValue(null);

      await handle({ event: mockEvent, resolve: mockResolve });
      expect(mockResolve).toHaveBeenCalledWith(mockEvent);
    });

    it('redirects authenticated user to /dashboard if visiting login page', async () => {
      const validToken = createFakeJwt('user-123', 600);
      mockEvent.cookies.get.mockImplementation((name) => {
        if (name === 'accessToken') return validToken;
        return null;
      });

      mockEvent.url = new URL('http://localhost:3210/login');

      await expect(handle({ event: mockEvent, resolve: mockResolve })).rejects.toThrow(
        /Redirect to \/dashboard with status 307/
      );
    });

    it('redirects authenticated user to /dashboard if visiting register page', async () => {
      const validToken = createFakeJwt('user-123', 600);
      mockEvent.cookies.get.mockImplementation((name) => {
        if (name === 'accessToken') return validToken;
        return null;
      });

      mockEvent.url = new URL('http://localhost:3210/register');

      await expect(handle({ event: mockEvent, resolve: mockResolve })).rejects.toThrow(
        /Redirect to \/dashboard with status 307/
      );
    });

    it('redirects authenticated user to /dashboard if visiting root (/)', async () => {
      const validToken = createFakeJwt('user-123', 600);
      mockEvent.cookies.get.mockImplementation((name) => {
        if (name === 'accessToken') return validToken;
        return null;
      });

      mockEvent.url = new URL('http://localhost:3210/');

      await expect(handle({ event: mockEvent, resolve: mockResolve })).rejects.toThrow(
        /Redirect to \/dashboard with status 307/
      );
    });
  });
});
