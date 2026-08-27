import { Hono } from 'hono';
import { registerUser, loginUser, verifyRefreshToken, generateTokens, completeOnboarding } from '../services/auth.service.js';
import { User } from '../models/user.js';
import { requireAuth } from '../middlewares/auth.js';
import { normalizePhoneNumber } from '../lib/phone.js';
import { sendOtpToWhatsapp, resolveWaJid, getBotPhone } from '../services/whatsapp.service.js';

const authRouter = new Hono();

/**
 * Normalizes authentication-related errors to return friendly user-facing messages.
 * @param {Error|any} error - The caught exception.
 * @returns {{ message: string, status: number }} Friendly error message and HTTP status code.
 */
function normalizeAuthError(error) {
  let status = error.status || 500;
  let message = error.message || 'Terjadi kesalahan server internal. Silakan coba beberapa saat lagi.';

  if (error.name === 'ValidationError') {
    status = 400;
    message = Object.values(error.errors).map(e => e.message).join(', ');
  } else if (error.code === 11000 || (error.message && (error.message.includes('E11000') || error.message.includes('Email already exists')))) {
    status = 409;
    message = 'Email sudah terdaftar. Silakan gunakan email lain.';
  } else if (error.code === 121 || (error.message && error.message.includes('Document failed validation'))) {
    status = 400;
    message = 'Format data tidak sesuai dengan aturan database. Silakan hubungi administrator.';
  } else if (status === 500) {
    console.error('[AUTH ROUTE ERROR]:', error);
    message = 'Terjadi kesalahan server internal. Silakan coba beberapa saat lagi.';
  }

  return { message, status };
}

authRouter.post('/register', async (c) => {
  try {
    const body = await c.req.json();
    if (!body.name || !body.email || !body.password) {
      return c.json({ error: 'Missing name, email, or password' }, 400);
    }
    if (body.password.length < 8) {
      return c.json({ error: 'Password must be at least 8 characters long' }, 400);
    }
    const data = await registerUser(body);
    return c.json(data, 201);
  } catch (error) {
    const { message, status } = normalizeAuthError(error);
    return c.json({ error: message }, status);
  }
});

authRouter.post('/login', async (c) => {
  try {
    const body = await c.req.json();
    if (!body.email || !body.password) {
      return c.json({ error: 'Missing email or password' }, 400);
    }
    const data = await loginUser(body);
    return c.json(data, 200);
  } catch (error) {
    const { message, status } = normalizeAuthError(error);
    return c.json({ error: message }, status);
  }
});

authRouter.post('/refresh', async (c) => {
  try {
    const body = await c.req.json();
    if (!body.refreshToken) {
      return c.json({ error: 'Missing refreshToken' }, 400);
    }
    const decoded = verifyRefreshToken(body.refreshToken);
    if (!decoded) {
      return c.json({ error: 'Invalid or expired refresh token' }, 401);
    }
    const user = await User.findById(decoded.userId);
    if (!user) {
      return c.json({ error: 'User not found' }, 401);
    }
    const tokens = generateTokens(user._id.toString());
    return c.json(tokens, 200);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

authRouter.post('/link-whatsapp', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    if (!body.phone) {
      return c.json({ error: 'Missing phone number' }, 400);
    }
    
    const normalized = normalizePhoneNumber(body.phone);
    if (!normalized) {
      return c.json({ error: 'Invalid phone number format' }, 400);
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpires = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    if (!getBotPhone()) {
      return c.json({ error: 'WhatsApp bot is offline. Please make sure the bot is running and connected.' }, 500);
    }

    await User.findByIdAndUpdate(userId, {
      phone: normalized,
      otpCode: otp,
      otpExpires: otpExpires
    });

    try {
      await sendOtpToWhatsapp(normalized, otp);
    } catch (waError) {
      console.warn('[WA BIND] Failed to send OTP message, proceeding to fail-safe 1-Click verify:', waError.message);
    }

    return c.json({ success: true, message: 'OTP generated', otp }, 200);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

authRouter.post('/verify-whatsapp', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json();
    if (!body.phone || !body.otp) {
      return c.json({ error: 'Missing phone number or OTP code' }, 400);
    }

    const normalized = normalizePhoneNumber(body.phone);
    const user = await User.findById(userId);
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }

    if (!user.otpCode || !user.otpExpires || user.otpExpires < new Date() || user.otpCode !== body.otp) {
      return c.json({ error: 'Invalid or expired OTP code' }, 400);
    }

    console.log(`[WA BIND] User ${user.email} submitting OTP for phone: ${normalized}`);
    const waJid = await resolveWaJid(normalized);
    console.log(`[WA BIND] Setting User properties - phone: ${normalized}, waJid: ${waJid}, waVerified: true`);
    user.phone = normalized;
    if (!user.waJid || !user.waJid.endsWith('@lid') || !user.waVerified) {
      user.waJid = waJid;
    }
    user.waVerified = true;
    user.otpCode = null;
    user.otpExpires = null;
    
    await user.save();
    console.log(`[WA BIND] User successfully saved in database with phone: ${user.phone}, waJid: ${user.waJid}, waVerified: ${user.waVerified}`);

    return c.json({ success: true, message: 'WhatsApp number linked and verified successfully' }, 200);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

authRouter.post('/onboarding', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const body = await c.req.json().catch(() => ({}));
    const result = await completeOnboarding({
      userId,
      defaultCurrency: body.defaultCurrency,
      initialBalance: body.initialBalance
    });
    return c.json(result, 200);
  } catch (error) {
    const { message, status } = normalizeAuthError(error);
    return c.json({ error: message }, status);
  }
});

authRouter.get('/me', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const user = await User.findById(userId);
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }
    const botPhone = getBotPhone();
    return c.json({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      waJid: user.waJid,
      waVerified: user.waVerified,
      defaultCurrency: user.defaultCurrency || 'IDR',
      isOnboarded: user.isOnboarded || false,
      botPhone: botPhone
    }, 200);
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

export default authRouter;
