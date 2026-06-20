import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { registerUser, loginUser, generateTokens, verifyAccessToken, verifyRefreshToken } from './auth.service.js';
import { User } from '../models/user.js';
import { Pocket } from '../models/pocket.js';
import { connectDB, disconnectDB } from '../lib/db.js';

describe('Auth Service', () => {
  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await Pocket.deleteMany({});
  });

  afterAll(async () => {
    await User.deleteMany({});
    await Pocket.deleteMany({});
    await disconnectDB();
  });

  it('should register a new user successfully and hash passwords', async () => {
    const result = await registerUser({
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123'
    });
    expect(result.user.name).toBe('John Doe');
    expect(result.user.email).toBe('john@example.com');
    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();
  });

  it('should prevent registering duplicate email addresses', async () => {
    await expect(
      registerUser({
        name: 'Jane Doe',
        email: 'john@example.com',
        password: 'password123'
      })
    ).rejects.toThrow('Email already exists');
  });

  it('should login user with correct password', async () => {
    const result = await loginUser({ email: 'john@example.com', password: 'password123' });
    expect(result.user.email).toBe('john@example.com');
    expect(result.accessToken).toBeDefined();
  });

  it('should reject login user with incorrect credentials', async () => {
    await expect(
      loginUser({ email: 'john@example.com', password: 'wrongpassword' })
    ).rejects.toThrow('Invalid email or password');
  });

  it('should issue tokens that verify correctly', () => {
    const { accessToken, refreshToken } = generateTokens('testuser123');
    const accessPayload = verifyAccessToken(accessToken);
    expect(accessPayload.userId).toBe('testuser123');
    const refreshPayload = verifyRefreshToken(refreshToken);
    expect(refreshPayload.userId).toBe('testuser123');
  });
});
