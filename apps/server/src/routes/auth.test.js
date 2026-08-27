import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import app from '../index.js';
import { User } from '../models/user.js';
import { connectDB, disconnectDB } from '../lib/db.js';

describe('Auth Routes Integration', () => {
  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
  });

  afterAll(async () => {
    await User.deleteMany({});
    await disconnectDB();
  });

  it('POST /api/auth/register fails on short password', async () => {
    const res = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Shorty', email: 'short@ex.com', password: '123' })
    });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain('at least 8 characters');
  });

  it('POST /api/auth/register registers and POST /api/auth/login logs in', async () => {
    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice', email: 'alice@ex.com', password: 'password123' })
    });
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.accessToken).toBeDefined();

    const logRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@ex.com', password: 'password123' })
    });
    expect(logRes.status).toBe(200);
    const logJson = await logRes.json();
    expect(logJson.accessToken).toBeDefined();
  });

  it('POST /api/auth/link-whatsapp and /verify-whatsapp flow works', async () => {
    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'WA User', email: 'wauser@ex.com', password: 'password123' })
    });
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    const token = regJson.accessToken;

    const noAuthRes = await app.request('/api/auth/link-whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '08123456789' })
    });
    expect(noAuthRes.status).toBe(401);

    const invalidPhoneRes = await app.request('/api/auth/link-whatsapp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ phone: 'invalid-phone-abc' })
    });
    expect(invalidPhoneRes.status).toBe(400);

    const linkRes = await app.request('/api/auth/link-whatsapp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ phone: '08123456789' })
    });
    expect(linkRes.status).toBe(200);
    const linkJson = await linkRes.json();
    expect(linkJson.success).toBe(true);

    const userInDb = await User.findOne({ email: 'wauser@ex.com' });
    expect(userInDb.phone).toBe('628123456789');
    expect(userInDb.otpCode).toBeDefined();
    expect(userInDb.otpCode.length).toBe(6);
    expect(userInDb.otpExpires).toBeDefined();

    const verifyFailRes = await app.request('/api/auth/verify-whatsapp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ phone: '08123456789', otp: '999999' })
    });
    expect(verifyFailRes.status).toBe(400);

    const verifySuccessRes = await app.request('/api/auth/verify-whatsapp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ phone: '08123456789', otp: userInDb.otpCode })
    });
    expect(verifySuccessRes.status).toBe(200);
    const verifyJson = await verifySuccessRes.json();
    expect(verifyJson.success).toBe(true);

    const verifiedUser = await User.findOne({ email: 'wauser@ex.com' });
    expect(verifiedUser.phone).toBe('628123456789');
    expect(verifiedUser.waJid).toBe('628123456789@s.whatsapp.net');
    expect(verifiedUser.waVerified).toBe(true);
    expect(verifiedUser.otpCode).toBeNull();
    expect(verifiedUser.otpExpires).toBeNull();

    // 7. Get user profile /me
    const meRes = await app.request('/api/auth/me', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.email).toBe('wauser@ex.com');
    expect(meJson.phone).toBe('628123456789');
    expect(meJson.waJid).toBe('628123456789@s.whatsapp.net');
    expect(meJson.waVerified).toBe(true);
    expect(meJson.botPhone).toBe('6283125996150');
  });

  it('POST /api/auth/register fails and returns friendly message on duplicate email registration', async () => {
    const res1 = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob', email: 'bob_duplicate@ex.com', password: 'password123' })
    });
    expect(res1.status).toBe(201);

    const res2 = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob Duplicate', email: 'bob_duplicate@ex.com', password: 'password123' })
    });
    expect(res2.status).toBe(409);
    const json = await res2.json();
    expect(json.error).toBe('Email sudah terdaftar. Silakan gunakan email lain.');
  });

  it('POST /api/auth/onboarding updates currency, sets initial balance, creates transaction and marks user as onboarded', async () => {
    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Onboarding User', email: 'onboard@ex.com', password: 'password123' })
    });
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.user.isOnboarded).toBe(false);
    expect(regJson.user.defaultCurrency).toBe('IDR');
    const token = regJson.accessToken;

    // Call onboarding endpoint with custom currency and initial balance
    const onboardRes = await app.request('/api/auth/onboarding', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        defaultCurrency: 'USD',
        initialBalance: 500000
      })
    });
    expect(onboardRes.status).toBe(200);
    const onboardJson = await onboardRes.json();
    expect(onboardJson.status).toBe('success');
    expect(onboardJson.user.isOnboarded).toBe(true);
    expect(onboardJson.user.defaultCurrency).toBe('USD');

    // Verify GET /me returns updated onboarding status
    const meRes = await app.request('/api/auth/me', {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.isOnboarded).toBe(true);
    expect(meJson.defaultCurrency).toBe('USD');
  });

  it('POST /api/auth/onboarding falls back to IDR when currency is omitted', async () => {
    const regRes = await app.request('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Fallback User', email: 'fallback@ex.com', password: 'password123' })
    });
    const regJson = await regRes.json();
    const token = regJson.accessToken;

    const onboardRes = await app.request('/api/auth/onboarding', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        initialBalance: 0
      })
    });
    expect(onboardRes.status).toBe(200);
    const onboardJson = await onboardRes.json();
    expect(onboardJson.user.defaultCurrency).toBe('IDR');
    expect(onboardJson.user.isOnboarded).toBe(true);
  });
});
