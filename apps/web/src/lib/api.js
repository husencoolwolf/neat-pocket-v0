import { PUBLIC_API_URL } from '$env/static/public';
import { redirect } from '@sveltejs/kit';

export async function apiFetch(url, options = {}, cookies = null) {
  const apiURL = PUBLIC_API_URL || 'http://localhost:3001';
  const isServer = typeof window === 'undefined';
  
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  if (isServer) {
    // Server-side loader execution: Fetch directly from Hono API using token
    const cleanUrl = url.startsWith('/') ? url : `/${url}`;
    const headers = { ...options.headers };
    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    
    if (cookies) {
      const accessToken = cookies.get('accessToken');
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }
    }
    
    try {
      const res = await fetch(`${apiURL}${cleanUrl}`, {
        ...options,
        headers
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed with status ${res.status}`);
      }

      return await res.json();
    } catch (e) {
      console.error(`Server API Fetch Error [${cleanUrl}]:`, e);
      throw e;
    }
  } else {
    // Client-side browser execution: Route through local SvelteKit Proxy
    // Convert path to /api/path (relative to localhost:3210)
    let proxyPath = url;
    if (url.startsWith('/api')) {
      proxyPath = url;
    } else {
      proxyPath = `/api${url.startsWith('/') ? url : `/${url}`}`;
    }
    
    const headers = { ...options.headers };
    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    
    try {
      const res = await fetch(proxyPath, {
        ...options,
        headers
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed with status ${res.status}`);
      }

      return await res.json();
    } catch (e) {
      console.error(`Client Proxy Fetch Error [${proxyPath}]:`, e);
      throw e;
    }
  }
}

/**
 * Handles errors occurring during SvelteKit load functions.
 * If the error indicates an unauthorized request (invalid or expired token),
 * it clears the session cookies and redirects the user to the login page.
 * Otherwise, it returns the provided default data.
 *
 * @param {Error|any} error - The caught error object
 * @param {import('@sveltejs/kit').Cookies} cookies - SvelteKit cookies helper
 * @param {any} defaultData - The fallback data to return if not unauthorized
 * @returns {any} The fallback default data if not redirected
 * @throws {import('@sveltejs/kit').Redirect} Redirects to /login if unauthorized
 */
export function handleLoadError(error, cookies, defaultData) {
  const message = (error && typeof error === 'object' && error.message) ? error.message : String(error || '');
  const isUnauthorized = 
    message.toLowerCase().includes('unauthorized') || 
    message.includes('401') || 
    (error && (error.status === 401 || error.statusCode === 401));
  if (isUnauthorized) {
    cookies.delete('accessToken', { path: '/' });
    cookies.delete('refreshToken', { path: '/' });
    throw redirect(307, '/login');
  }
  return defaultData;
}
