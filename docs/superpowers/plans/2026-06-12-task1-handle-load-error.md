# Create `handleLoadError` Helper in `api.js` and Its Unit Test

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a central error handling utility `handleLoadError` in SvelteKit client/server API requests to handle unauthorized load errors by deleting tokens and redirecting to the login page.

**Architecture:** Export `handleLoadError` from `apps/web/src/lib/api.js`. If an error's message contains "Unauthorized" or "401", delete the `accessToken` and `refreshToken` cookies and redirect to `/login` using SvelteKit's `redirect(307, '/login')`. Otherwise, return the default data passed to it.

**Tech Stack:** SvelteKit 2, JavaScript, Vitest.

---

## Planning Details

### What We Are Going To Do
1. Create `apps/web/src/lib/api.test.js` and write failing tests for `handleLoadError`.
2. Run the test command `pnpm --filter neat-pocket-web test api.test.js` to verify the tests fail.
3. Modify `apps/web/src/lib/api.js` to implement and export `handleLoadError`.
4. Run the tests again to verify they pass.
5. Verify production compilation is clean with `pnpm --filter neat-pocket-web build`.

### Root Cause
Currently, when the JWT access token expires or is invalid, the API requests fail with unauthorized errors (like status code 401). However, the page loaders catch these exceptions in generic catch blocks and return default values, which hides the unauthorized state from the SvelteKit framework and prevents the user from being redirected to `/login`.

### Tests We Are Going To Do
- **Automated Tests:**
  - In `apps/web/src/lib/api.test.js`, test that `handleLoadError` deletes `accessToken` and `refreshToken` cookies and throws a redirect to `/login` when the error message contains "Unauthorized" or "401".
  - Test that `handleLoadError` returns the provided `defaultData` and does not delete cookies when the error is not unauthorized.
- **Manual Verification:**
  - Run the Vitest test runner.
  - Run the production build command (`pnpm --filter neat-pocket-web build`).

### Warnings and Risks
- **Matching Error Messages:** Be careful to check for 'Unauthorized' and '401' properly (case-sensitivity/substring check).
- **SvelteKit Redirect in Vitest:** SvelteKit's `redirect` function throws a specific Redirect object. We need to ensure Vitest correctly asserts that this is thrown. If Vitest has issues importing `@sveltejs/kit` in a unit test environment, we might need to mock or handle it.

---

### Task 1: Create `handleLoadError` helper in `api.js` and its unit test

**Files:**
- Modify: `apps/web/src/lib/api.js`
- Create: `apps/web/src/lib/api.test.js`

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/lib/api.test.js` containing tests for `handleLoadError` checking unauthorized error handling (deleting cookies and redirecting) and other error handling (returning default data).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter neat-pocket-web test api.test.js`
Expected: Fail because `handleLoadError` is not defined or exported.

- [ ] **Step 3: Implement `handleLoadError` in `api.js`**

Add `handleLoadError` implementation to `apps/web/src/lib/api.js`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter neat-pocket-web test api.test.js`
Expected: PASS.

- [ ] **Step 5: Verify build succeeds**

Run: `pnpm --filter neat-pocket-web build`
Expected: Success.
