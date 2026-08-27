import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { User } from '../models/user.js';
import { Pocket } from '../models/pocket.js';
import dotenv from 'dotenv';
dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'dev-jwt-access-secret-key-123456';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-jwt-refresh-secret-key-123456';

/**
 * Hashes a plaintext password using bcrypt with standard salt rounds.
 *
 * @param {string} password - Plaintext password to hash.
 * @returns {Promise<string>} Salted and hashed password string.
 */
export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

/**
 * Compares a plaintext password against a stored bcrypt hash.
 *
 * @param {string} password - Plaintext password attempt.
 * @param {string} hash - Stored bcrypt password hash.
 * @returns {Promise<boolean>} True if password matches the hash.
 */
export async function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

/**
 * Generates short-lived access and long-lived refresh JWT tokens for an authenticated user.
 *
 * @param {string} userId - User ID string.
 * @returns {{accessToken: string, refreshToken: string}} Generated JWT tokens.
 */
export function generateTokens(userId) {
  const accessToken = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '15m' });
  const refreshToken = jwt.sign({ userId }, JWT_REFRESH_SECRET, { expiresIn: '30d' });
  return { accessToken, refreshToken };
}

/**
 * Verifies and decodes a JWT access token.
 *
 * @param {string} token - Access token string.
 * @returns {object|null} Decoded token payload if valid, or null if expired/invalid.
 */
export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return null;
  }
}

/**
 * Verifies and decodes a JWT refresh token.
 *
 * @param {string} token - Refresh token string.
 * @returns {object|null} Decoded token payload if valid, or null if expired/invalid.
 */
export function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET);
  } catch (e) {
    return null;
  }
}

import { createTransaction } from './finance.service.js';
import { ensureUserCategories } from './category.service.js';

/**
 * Registers a new user account, creates default pocket, and initializes category catalog.
 *
 * @param {object} params - Registration credentials.
 * @param {string} params.name - User's display name.
 * @param {string} params.email - User's email address.
 * @param {string} params.password - User's plaintext password.
 * @returns {Promise<object>} Authenticated user profile and JWT tokens.
 */
export async function registerUser({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) {
    const err = new Error('Email already exists');
    err.status = 409;
    throw err;
  }
  const passwordHash = await hashPassword(password);
  const user = new User({
    name,
    email,
    passwordHash,
    defaultCurrency: 'IDR',
    isOnboarded: false
  });
  await user.save();

  // Create initial default pocket for new registered user
  const defaultPocket = new Pocket({
    userId: user._id,
    name: 'Uang Tunai',
    kind: 'cash',
    isDefault: true,
    currency: 'IDR',
    currentBalance: 0
  });
  await defaultPocket.save();

  // Ensure default categories catalog is initialized for the newly registered user
  await ensureUserCategories(user._id);

  const tokens = generateTokens(user._id.toString());
  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      defaultCurrency: user.defaultCurrency || 'IDR',
      isOnboarded: user.isOnboarded || false
    },
    ...tokens
  };
}

/**
 * Authenticates user credentials and returns tokens along with user profile.
 *
 * @param {object} params - Login credentials.
 * @param {string} params.email - User email.
 * @param {string} params.password - Plaintext password.
 * @returns {Promise<object>} Authenticated user profile and JWT tokens.
 */
export async function loginUser({ email, password }) {
  const user = await User.findOne({ email });
  if (!user || !user.passwordHash) {
    const err = new Error('Invalid email or password');
    err.status = 401;
    throw err;
  }
  const isMatch = await comparePassword(password, user.passwordHash);
  if (!isMatch) {
    const err = new Error('Invalid email or password');
    err.status = 401;
    throw err;
  }

  // Ensure categories exist for user on login
  await ensureUserCategories(user._id);

  const tokens = generateTokens(user._id.toString());
  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      defaultCurrency: user.defaultCurrency || 'IDR',
      isOnboarded: user.isOnboarded || false
    },
    ...tokens
  };
}

/**
 * Completes user onboarding by setting default currency, initial cash balance, and marking user as onboarded.
 *
 * @param {object} params - Onboarding parameters.
 * @param {string} params.userId - Authenticated user's ObjectId string.
 * @param {string} [params.defaultCurrency] - User selected currency (fallback to 'IDR').
 * @param {number} [params.initialBalance] - Initial cash balance for default pocket.
 * @returns {Promise<object>} Status and updated user summary.
 */
export async function completeOnboarding({ userId, defaultCurrency, initialBalance }) {
  const currency = (defaultCurrency && typeof defaultCurrency === 'string' && defaultCurrency.trim())
    ? defaultCurrency.trim().toUpperCase()
    : 'IDR';

  const balance = typeof initialBalance === 'number' && !isNaN(initialBalance) && initialBalance >= 0
    ? initialBalance
    : 0;

  const user = await User.findById(userId);
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  user.defaultCurrency = currency;
  user.isOnboarded = true;
  await user.save();

  // Ensure default categories exist for user upon onboarding completion
  await ensureUserCategories(user._id);

  // Find or create default pocket
  let defaultPocket = await Pocket.findOne({ userId, isDefault: true });
  if (!defaultPocket) {
    defaultPocket = await Pocket.findOne({ userId, kind: 'cash' });
  }
  if (!defaultPocket) {
    defaultPocket = new Pocket({
      userId,
      name: 'Uang Tunai',
      kind: 'cash',
      isDefault: true,
      currentBalance: 0
    });
  }

  defaultPocket.currency = currency;
  defaultPocket.isDefault = true;
  defaultPocket.currentBalance = 0; // reset before optional initial transaction
  await defaultPocket.save();

  if (balance > 0) {
    await createTransaction({
      userId,
      type: 'income',
      category: 'Saldo Awal',
      amount: balance,
      pocketId: defaultPocket._id,
      note: 'Saldo Awal Onboarding',
      date: new Date(),
      source: 'web'
    });
  }

  return {
    status: 'success',
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      defaultCurrency: user.defaultCurrency,
      isOnboarded: user.isOnboarded
    }
  };
}
