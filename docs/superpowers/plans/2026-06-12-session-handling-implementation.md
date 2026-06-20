# Session Handling & Token Expiration Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ensure frontend SvelteKit correctly validates access token expiration, auto-refreshes using refresh token if needed, and redirects unauthorized loads to `/login`.

**Architecture:** Use SvelteKit's `hooks.server.js` to proactively validate JWT expiry and refresh tokens. Use a shared `handleLoadError` utility to intercept 401 load exceptions and redirect.

**Tech Stack:** SvelteKit 2, JavaScript, Vitest.

---

### Task 1: Create `handleLoadError` helper in `api.js` and its unit test

**Files:**
- Modify: `apps/web/src/lib/api.js`
- Create: `apps/web/src/lib/api.test.js`

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/lib/api.test.js`:
```javascript
import { describe, it, expect, vi } from 'vitest';
import { handleLoadError } from './api.js';

describe('handleLoadError', () => {
  it('throws redirect if unauthorized', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = new Error('Unauthorized: Missing token');
    expect(() => handleLoadError(error, mockCookies, { data: [] })).toThrow();
    expect(mockCookies.delete).toHaveBeenCalledWith('accessToken', { path: '/' });
    expect(mockCookies.delete).toHaveBeenCalledWith('refreshToken', { path: '/' });
  });

  it('returns defaultData if not unauthorized', () => {
    const mockCookies = {
      delete: vi.fn()
    };
    const error = new Error('Some database error');
    const result = handleLoadError(error, mockCookies, { data: [] });
    expect(result).toEqual({ data: [] });
    expect(mockCookies.delete).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter neat-pocket-web test api.test.js`
Expected: Fail since `handleLoadError` is not defined or exported.

- [ ] **Step 3: Implement `handleLoadError` in `api.js`**

Append to `apps/web/src/lib/api.js`:
```javascript
import { redirect } from '@sveltejs/kit';

export function handleLoadError(error, cookies, defaultData) {
  const isUnauthorized = error.message?.includes('Unauthorized') || error.message?.includes('401');
  if (isUnauthorized) {
    cookies.delete('accessToken', { path: '/' });
    cookies.delete('refreshToken', { path: '/' });
    throw redirect(307, '/login');
  }
  return defaultData;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter neat-pocket-web test api.test.js`
Expected: PASS

---

### Task 2: Implement proper token expiry validation and auto-refresh in `hooks.server.js`

**Files:**
- Modify: `apps/web/src/hooks.server.js`

- [ ] **Step 1: Modify `hooks.server.js`**

Update `apps/web/src/hooks.server.js` content to:
```javascript
import { PUBLIC_API_URL } from '$env/static/public';
import { redirect } from '@sveltejs/kit';

export async function handle({ event, resolve }) {
  let accessToken = event.cookies.get('accessToken') || null;
  const refreshToken = event.cookies.get('refreshToken') || null;

  let isExpired = false;
  if (accessToken) {
    try {
      const parts = accessToken.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
        if (payload.exp && payload.exp * 1000 < Date.now()) {
          isExpired = true;
        }
      } else {
        isExpired = true;
      }
    } catch (e) {
      isExpired = true;
    }
  }

  if ((!accessToken || isExpired) && refreshToken) {
    try {
      const res = await fetch(`${PUBLIC_API_URL || 'http://localhost:3001'}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      });
      if (res.ok) {
        const data = await res.json();
        accessToken = data.accessToken;
        event.cookies.set('accessToken', accessToken, {
          path: '/',
          httpOnly: true,
          secure: false, // Set true in production
          sameSite: 'lax',
          maxAge: 15 * 60 // 15 mins
        });
      } else {
        event.cookies.delete('accessToken', { path: '/' });
        event.cookies.delete('refreshToken', { path: '/' });
        accessToken = null;
      }
    } catch (err) {
      console.error('Failed to auto-refresh session tokens in hook:', err);
      event.cookies.delete('accessToken', { path: '/' });
      event.cookies.delete('refreshToken', { path: '/' });
      accessToken = null;
    }
  } else if (isExpired && !refreshToken) {
    event.cookies.delete('accessToken', { path: '/' });
    accessToken = null;
  }

  if (accessToken && !isExpired) {
    try {
      const parts = accessToken.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
        event.locals.user = { id: payload.userId };
      }
    } catch (e) {
      event.locals.user = null;
    }
  } else {
    event.locals.user = null;
  }

  const isAuthRoute = event.url.pathname.startsWith('/login') || event.url.pathname.startsWith('/register');

  if (!event.locals.user) {
    if (!isAuthRoute && event.url.pathname !== '/' && !event.url.pathname.startsWith('/api')) {
      throw redirect(307, '/login');
    }
  } else {
    if (isAuthRoute || event.url.pathname === '/') {
      throw redirect(307, '/dashboard');
    }
  }

  return await resolve(event);
}
```

- [ ] **Step 2: Verify existing backend tests still pass**

Run: `pnpm --filter neat-pocket-server test`
Expected: PASS

---

### Task 3: Update Dashboard Page Loader to use `handleLoadError`

**Files:**
- Modify: `apps/web/src/routes/dashboard/+page.server.js`

- [ ] **Step 1: Edit `apps/web/src/routes/dashboard/+page.server.js`**

Modify content to:
```javascript
import { apiFetch, handleLoadError } from '$lib/api.js';

export async function load({ fetch, cookies }) {
  try {
    const summary = await apiFetch('/api/transactions/summary', {}, cookies);
    const pockets = await apiFetch('/api/pockets', {}, cookies);
    const transactions = await apiFetch('/api/transactions?limit=5', {}, cookies);

    return {
      summary,
      pockets: pockets.data || [],
      recentTransactions: transactions.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, {
      summary: { income: 0, expense: 0, saving: 0, net: 0 },
      pockets: [],
      recentTransactions: []
    });
  }
}
```

---

### Task 4: Update other Page Loaders to use `handleLoadError`

**Files:**
- Modify: `apps/web/src/routes/pockets/+page.server.js`
- Modify: `apps/web/src/routes/pockets/[id]/+page.server.js`
- Modify: `apps/web/src/routes/transactions/+page.server.js`

- [ ] **Step 1: Edit `apps/web/src/routes/pockets/+page.server.js`**

Modify content to:
```javascript
import { apiFetch, handleLoadError } from '$lib/api.js';

export async function load({ cookies }) {
  try {
    const res = await apiFetch('/api/pockets', {}, cookies);
    return {
      pockets: res.data || []
    };
  } catch (e) {
    return handleLoadError(e, cookies, { pockets: [] });
  }
}
```

- [ ] **Step 2: Edit `apps/web/src/routes/pockets/[id]/+page.server.js`**

Modify content to:
```javascript
import { apiFetch, handleLoadError } from '$lib/api.js';

export async function load({ params, cookies }) {
  const pocketId = params.id;
  try {
    const pocket = await apiFetch(`/api/pockets/${pocketId}`, {}, cookies);
    const entries = await apiFetch(`/api/pockets/${pocketId}/entries`, {}, cookies);

    return {
      pocket,
      entries: entries.data || []
    };
  } catch (e) {
    console.error('Failed to load pocket details:', e);
    return handleLoadError(e, cookies, {
      pocket: null,
      entries: []
    });
  }
}
```

- [ ] **Step 3: Edit `apps/web/src/routes/transactions/+page.server.js`**

Modify content to:
```javascript
import { apiFetch, handleLoadError } from '$lib/api.js';

export async function load({ url, cookies }) {
  try {
    const page = url.searchParams.get('page') || '1';
    const type = url.searchParams.get('type') || '';
    const category = url.searchParams.get('category') || '';
    const queryParams = new URLSearchParams({ page, limit: '20' });

    if (type) queryParams.set('type', type);
    if (category) queryParams.set('category', category);

    const res = await apiFetch(`/api/transactions?${queryParams.toString()}`, {}, cookies);
    return {
      transactions: res.data || [],
      total: res.total || 0,
      page: res.page || 1,
      limit: res.limit || 20
    };
  } catch (e) {
    return handleLoadError(e, cookies, { transactions: [], total: 0, page: 1, limit: 20 });
  }
}
```

---

### Task 5: Final validation and build testing

- [ ] **Step 1: Run frontend tests**

Run: `pnpm --filter neat-pocket-web test`
Expected: PASS

- [ ] **Step 2: Test production compilation**

Run: `pnpm --filter neat-pocket-web build`
Expected: Successful compile with no type or import errors.
