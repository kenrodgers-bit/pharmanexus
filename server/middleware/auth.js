import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User from '../models/User.js';

const jwtSecret = process.env.JWT_SECRET || 'replace-with-a-long-random-secret';

export const generateAccessToken = (user) => {
  const payload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    name: user.name,
  };
  return jwt.sign(payload, jwtSecret, { expiresIn: '12h' });
};

export const generateRefreshToken = () => crypto.randomBytes(32).toString('hex');

export const authenticateAccessToken = async (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Missing access token' });

  try {
    const payload = jwt.verify(token, jwtSecret);
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token' });
  }
};

export const authenticateRefreshToken = async (req, res, next) => {
  const { refreshToken } = req.cookies || {};
  if (!refreshToken) return res.status(401).json({ error: 'Missing refresh token' });

  const user = await User.findOne({ refreshToken }).select('+refreshToken +passwordHash');
  if (!user) return res.status(401).json({ error: 'Refresh token invalid' });
  if (!user.active) return res.status(403).json({ error: 'Account is inactive' });

  req.userModel = user;
  return next();
};

export const requireRoles = (roles = []) => (req, res, next) => {
  if (!req.user || (roles.length && !roles.includes(req.user.role))) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  return next();
};

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const issueTokens = async (user) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken();
  user.refreshToken = refreshToken;
  await user.save();
  return { accessToken, refreshToken };
};
