import { PUBLIC_API_URL } from '$env/static/public';
import { redirect } from '@sveltejs/kit';

/**
 * Decodes the payload of a JWT.
 * @param {string} token - The JWT token to decode.
 * @returns {object|null} The decoded payload or null if invalid.
 */
function decodeJwtPayload(token) {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
    return payload;
  } catch (err) {
    console.error('Failed to decode JWT payload:', err);
    return null;
  }
}

/**
 * Checks if the JWT payload indicates token expiration.
 * @param {object|null} payload - The decoded JWT payload.
 * @returns {boolean} True if the token is expired or payload is invalid, false otherwise.
 */
function isTokenExpired(payload) {
  if (!payload || !payload.exp) return true;
  // Use a 10-second buffer to prevent token expiring mid-request
  const clockBufferSeconds = 10;
  const currentTimeSeconds = Math.floor(Date.now() / 1000);
  return payload.exp < (currentTimeSeconds + clockBufferSeconds);
}

/**
 * Call the backend to refresh tokens using the refreshToken.
 * @param {string} refreshToken - The current refresh token.
 * @returns {Promise<{accessToken: string, refreshToken: string}|null>} The new tokens or null if failed.
 */
async function refreshSessionTokens(refreshToken) {
  const apiUrl = `${PUBLIC_API_URL || 'http://localhost:3001'}/api/auth/refresh`;
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refreshToken })
    });

    if (!response.ok) {
      console.error(`Token refresh API responded with status: ${response.status}`);
      return null;
    }

    const data = await response.json();
    if (!data.accessToken || !data.refreshToken) {
      console.error('Token refresh API response missing accessToken or refreshToken');
      return null;
    }

    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken
    };
  } catch (err) {
    console.error('Network or server error during token refresh:', err);
    return null;
  }
}

/**
 * Sets the access and refresh tokens in secure HttpOnly cookies.
 * @param {import('@sveltejs/kit').Cookies} cookies - SvelteKit cookies helper.
 * @param {string} accessToken - The access token JWT.
 * @param {string} refreshToken - The refresh token JWT.
 * @returns {void}
 */
function setSessionCookies(cookies, accessToken, refreshToken) {
  cookies.set('accessToken', accessToken, {
    path: '/',
    httpOnly: true,
    secure: false, // Set true in production if HTTPS is used
    sameSite: 'lax',
    maxAge: 15 * 60 // 15 mins
  });

  cookies.set('refreshToken', refreshToken, {
    path: '/',
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 // 30 days
  });
}

/**
 * Clears the session cookies from the client browser.
 * @param {import('@sveltejs/kit').Cookies} cookies - SvelteKit cookies helper.
 * @returns {void}
 */
function clearSessionCookies(cookies) {
  cookies.delete('accessToken', { path: '/' });
  cookies.delete('refreshToken', { path: '/' });
}

/**
 * SvelteKit Server Hook to intercept and handle requests.
 * @param {object} param0 - The SvelteKit event and resolve function.
 * @param {import('@sveltejs/kit').RequestEvent} param0.event - The SvelteKit RequestEvent.
 * @param {function} param0.resolve - The resolve function to proceed with the request.
 * @returns {Promise<Response>} The response after hook processing.
 */
export async function handle({ event, resolve }) {
  const { cookies } = event;
  let accessToken = cookies.get('accessToken') || null;
  const refreshToken = cookies.get('refreshToken') || null;

  let userPayload = decodeJwtPayload(accessToken);
  const isAccessExpired = isTokenExpired(userPayload);

  if ((!accessToken || isAccessExpired) && refreshToken) {
    // Attempt token refresh
    const newTokens = await refreshSessionTokens(refreshToken);
    if (newTokens) {
      setSessionCookies(cookies, newTokens.accessToken, newTokens.refreshToken);
      accessToken = newTokens.accessToken;
      userPayload = decodeJwtPayload(accessToken);
      event.locals.user = userPayload ? { id: userPayload.userId } : null;
    } else {
      // Refresh failed
      clearSessionCookies(cookies);
      event.locals.user = null;
    }
  } else if (accessToken && !isAccessExpired && userPayload) {
    // Valid active access token
    event.locals.user = { id: userPayload.userId };
  } else {
    // Access token expired/missing, and no refresh token
    clearSessionCookies(cookies);
    event.locals.user = null;
  }

  // Route guarding
  const path = event.url.pathname;
  const isAuthRoute = path.startsWith('/login') || path.startsWith('/register');
  const isRootRoute = path === '/';
  const isApiRoute = path.startsWith('/api');

  if (!event.locals.user) {
    if (!isAuthRoute && !isRootRoute && !isApiRoute) {
      throw redirect(307, '/login');
    }
  } else {
    // Only redirect to dashboard if the request is NOT a POST request (form action submit)
    if (event.request?.method !== 'POST' && (isAuthRoute || isRootRoute)) {
      throw redirect(307, '/dashboard');
    }
  }

  return resolve(event);
}
