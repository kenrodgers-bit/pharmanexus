import express from 'express';
import bcrypt from 'bcryptjs';
import { body } from 'express-validator';
import User from '../models/User.js';
import Setting from '../models/Setting.js';
import { validateRequest } from '../middleware/validate.js';
import { authenticateAccessToken, authenticateRefreshToken, cookieOptions, issueTokens } from '../middleware/auth.js';

const router = express.Router();

router.post(
  '/setup',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const existing = await User.countDocuments();
      if (existing > 0) return res.status(409).json({ error: 'Owner setup has already been completed' });

      const { name, username, password, email = '', phone = '', chemistName = '' } = req.body;
      const passwordHash = await bcrypt.hash(password, 12);
      const owner = new User({
        name: name.trim(),
        username: username.toLowerCase().trim(),
        email: email.trim(),
        phone: phone.trim(),
        role: 'admin',
        active: true,
        passwordHash,
        lastLogin: new Date(),
        passwordUpdatedAt: new Date(),
      });
      await owner.save();

      await Setting.updateOne(
        { key: 'business' },
        { key: 'business', value: { chemistName: chemistName.trim(), phone: phone.trim(), email: email.trim() } },
        { upsert: true }
      );

      const tokens = await issueTokens(owner);
      res.cookie('refreshToken', tokens.refreshToken, cookieOptions);
      res.status(201).json({ user: owner.toJSON(), accessToken: tokens.accessToken });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/login',
  [
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { username, password } = req.body;
      const user = await User.findOne({ username: username.toLowerCase().trim() }).select('+passwordHash');
      if (!user || !user.active) return res.status(401).json({ error: 'Invalid username or password' });

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return res.status(401).json({ error: 'Invalid username or password' });

      user.lastLogin = new Date();
      await user.save();
      const tokens = await issueTokens(user);
      res.cookie('refreshToken', tokens.refreshToken, cookieOptions);
      res.json({ user: user.toJSON(), accessToken: tokens.accessToken });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/setup', async (_req, res, next) => {
  try {
    const hasSetup = (await User.countDocuments()) > 0;
    res.json({ setupComplete: hasSetup });
  } catch (error) {
    next(error);
  }
});

router.post('/refresh', authenticateRefreshToken, async (req, res, next) => {
  try {
    const user = req.userModel;
    const tokens = await issueTokens(user);
    res.cookie('refreshToken', tokens.refreshToken, cookieOptions);
    res.json({ accessToken: tokens.accessToken, user: user.toJSON() });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', authenticateRefreshToken, async (req, res, next) => {
  try {
    const user = req.userModel;
    user.refreshToken = null;
    await user.save();
    res.clearCookie('refreshToken', cookieOptions);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.get('/me', authenticateAccessToken, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.sub);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: user.toJSON() });
  } catch (error) {
    next(error);
  }
});

router.put(
  '/change-password',
  authenticateAccessToken,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const user = await User.findById(req.user.sub).select('+passwordHash');
      if (!user) return res.status(404).json({ error: 'User not found' });

      const { currentPassword, newPassword } = req.body;
      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });

      user.passwordHash = await bcrypt.hash(newPassword, 12);
      user.passwordUpdatedAt = new Date();
      await user.save();
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }
);

router.put(
  '/profile',
  authenticateAccessToken,
  [
    body('avatarUrl')
      .optional({ values: 'falsy' })
      .isString()
      .isLength({ max: 700000 })
      .withMessage('Profile photo is too large'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const user = await User.findById(req.user.sub);
      if (!user) return res.status(404).json({ error: 'User not found' });
      if (typeof req.body.avatarUrl !== 'undefined') {
        user.avatarUrl = req.body.avatarUrl || '';
      }
      await user.save();
      res.json({ user: user.toJSON() });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
