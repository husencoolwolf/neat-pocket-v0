# API Fetch Server Detection Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix relative URL fetch errors on the server during login/register form actions by using robust server-side environment detection (`typeof window === 'undefined'`) in `apiFetch`.

**Architecture:** Update `apiFetch` in `api.js` to determine whether it is executing on the server or the client using `typeof window === 'undefined'`. Update unit tests in `api.test.js` to mock/simulate server and browser environments.

**Tech Stack:** SvelteKit 2, JavaScript, Vitest.

---

### Task 1: Update `apiFetch` environment detection and write unit tests

**Files:**
- Modify: `apps/web/src/lib/api.js`
- Modify: `apps/web/src/lib/api.test.js`

- [ ] **Step 1: Write tests for `isServer` detection in `api.test.js`**

Add tests to `apps/web/src/lib/api.test.js` to verify:
- When running in server-side context (`window` is undefined), `apiFetch` uses absolute API URLs even if `cookies` is null.
- When running in client-side context (`window` is defined), `apiFetch` uses relative proxy paths.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter neat-pocket-web test api.test.js`
Expected: Fail or crash with relative URL fetch errors.

- [ ] **Step 3: Modify `apiFetch` in `api.js`**

Update the implementation in `apps/web/src/lib/api.js` to check `typeof window === 'undefined'`:
```javascript
import { PUBLIC_API_URL } from '$env/static/public';
import { redirect } from '@sveltejs/kit';

export async function apiFetch(url, options = {}, cookies = null) {
  const apiURL = PUBLIC_API_URL || 'http://localhost:3001';
  const isServer = typeof window === 'undefined';
  
  if (isServer) {
    // Server-side execution: Fetch directly from Hono API using absolute URL
    const cleanUrl = url.startsWith('/') ? url : `/${url}`;
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };
    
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
    // Convert path to /api/path (relative to localhost:3000)
    let proxyPath = url;
    if (url.startsWith('/api')) {
      proxyPath = url;
    } else {
      proxyPath = `/api${url.startsWith('/') ? url : `/${url}`}`;
    }
    
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };
    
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
```

- [ ] **Step 4: Run tests to verify all tests pass**

Run: `pnpm --filter neat-pocket-web test`
Expected: PASS

- [ ] **Step 5: Verify build**

Run: `pnpm --filter neat-pocket-web build`
Expected: PASS
