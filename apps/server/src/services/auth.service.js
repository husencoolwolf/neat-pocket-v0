import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { User } from '../models/user.js';
import { Pocket } from '../models/pocket.js';
import dotenv from 'dotenv';
dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'dev-jwt-access-secret-key-123456';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-jwt-refresh-secret-key-123456';

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function generateTokens(userId) {
  const accessToken = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '15m' });
  const refreshToken = jwt.sign({ userId }, JWT_REFRESH_SECRET, { expiresIn: '30d' });
  return { accessToken, refreshToken };
}

export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return null;
  }
}

export function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET);
  } catch (e) {
    return null;
  }
}

export async function registerUser({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) {
    const err = new Error('Email already exists');
    err.status = 409;
    throw err;
  }
  const passwordHash = await hashPassword(password);
  const user = new User({ name, email, passwordHash });
  await user.save();

  // ponytail: automatically create default pocket for new registered user
  const defaultPocket = new Pocket({
    userId: user._id,
    name: 'Dompet Utama',
    kind: 'cash',
    isDefault: true,
    currentBalance: 0
  });
  await defaultPocket.save();

  const tokens = generateTokens(user._id.toString());
  return {
    user: { id: user._id.toString(), name: user.name, email: user.email },
    ...tokens
  };
}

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
  const tokens = generateTokens(user._id.toString());
  return {
    user: { id: user._id.toString(), name: user.name, email: user.email },
    ...tokens
  };
}
