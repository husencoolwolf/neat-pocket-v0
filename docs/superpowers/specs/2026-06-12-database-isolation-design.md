# Design Spec: Database Isolation for Testing

## 1. Goal
Isolate the development database (`neat_pocket`) from the testing database (`neat_pocket_test`) to prevent automated tests from clearing development data.

## 2. Root Cause
- The application connects to `mongodb://localhost:27017/neat_pocket` by default in both development and testing.
- Integration tests wipe the database clean on every run using `deleteMany({})` blocks.

## 3. Proposed Changes

### Backend: `apps/server/src/lib/db.js`
- Modify `connectDB` to check if `process.env.NODE_ENV === 'test'`.
- If running in a test environment, resolve the connection string to `process.env.MONGODB_URI_TEST` or default to `mongodb://localhost:27017/neat_pocket_test`.
- Otherwise, proceed with `process.env.MONGODB_URI` or `mongodb://localhost:27017/neat_pocket`.

## 4. Verification Plan
- Run backend tests to verify they connect to the isolated database and pass.
- Verify that development database contents remain intact.
