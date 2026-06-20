import { PUBLIC_API_URL } from '$env/static/public';

export async function fallback({ request, params, url, cookies }) {
  const apiURL = PUBLIC_API_URL || 'http://localhost:3001';
  const targetUrl = `${apiURL}/api/${params.path}${url.search}`;

  // Read accessToken from secure HttpOnly cookies
  const accessToken = cookies.get('accessToken');

  const headers = new Headers(request.headers);
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  // Delete cookie header so we do not pass raw cookie logs to backend
  headers.delete('cookie');

  let body = null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.arrayBuffer();
  }

  try {
    const res = await fetch(targetUrl, {
      method: request.method,
      headers,
      body
    });

    const responseHeaders = new Headers(res.headers);
    responseHeaders.delete('content-encoding');

    return new Response(res.body, {
      status: res.status,
      headers: responseHeaders
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
