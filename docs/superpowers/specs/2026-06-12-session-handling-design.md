# Design Spec: SvelteKit Session Handling & Token Expiration Fix

## 1. Goal
Ensure the SvelteKit frontend properly detects token expiration, automatically refreshes expired access tokens, and redirects the user to `/login` when unauthorized (instead of showing empty/zeroed screens).

## 2. Root Cause
- `hooks.server.js` only checked for the existence of `accessToken` and decoded the `userId` payload without checking the `exp` (expiration) timestamp.
- When the token was expired, the user remained on `/dashboard` (no redirect occurred).
- API fetches returned `401 Unauthorized`. The dashboard load function caught this exception and returned `{ income: 0, expense: 0, saving: 0, net: 0 }` silently.

## 3. Proposed Changes

### A. Frontend: `apps/web/src/hooks.server.js`
- Change cookie retrieval to use SvelteKit's standard `event.cookies.get(...)` instead of raw header parsing.
- Read `accessToken` and decode the payload. Check the `exp` claim.
- If `accessToken` is expired (or missing) and `refreshToken` is present, call the Hono `/api/auth/refresh` endpoint.
  - If refresh is successful: set the new `accessToken` cookie.
  - If refresh fails or is missing: delete session cookies, set local user to null, and let the route guard redirect to `/login`.

### B. Frontend: `apps/web/src/lib/api.js`
- Change server-side detection from relying on `cookies` parameter presence to checking `typeof window === 'undefined'`.
- This ensures that server-side Form Actions (like login and register, which do not pass `cookies` to `apiFetch`) use the absolute API URL instead of relative paths, avoiding the global fetch restriction.
- Add a helper function `handleLoadError(error, cookies, defaultData)`:
  - If the error contains `Unauthorized` or `401`, it deletes the cookies and throws a SvelteKit `redirect(307, '/login')`.
  - Otherwise, it returns the `defaultData` for non-auth errors.

### C. Frontend: Page Loaders
- Update `apps/web/src/routes/dashboard/+page.server.js` to use the new `handleLoadError` helper in its catch block.
- Update `apps/web/src/routes/pockets/+page.server.js`, `apps/web/src/routes/pockets/[id]/+page.server.js`, and `apps/web/src/routes/transactions/+page.server.js` to also use `handleLoadError` for proper authentication handling.

## 4. Verification Plan
- Run automated backend test suites to ensure they remain unaffected.
- Manually check that logging out, logging in, and normal page loads work.
- Test expiration handling by mocking an expired token.
