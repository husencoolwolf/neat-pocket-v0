import { verifyAccessToken } from '../services/auth.service.js';

export async function requireAuth(c, next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized: Missing token' }, 401);
  }
  const token = authHeader.split(' ')[1];
  const decoded = verifyAccessToken(token);
  if (!decoded) {
    return c.json({ error: 'Unauthorized: Invalid or expired token' }, 401);
  }
  c.set('userId', decoded.userId);
  await next();
}
