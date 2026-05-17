import express from 'express';
import bcrypt from 'bcryptjs';
import { body, param } from 'express-validator';
import User from '../models/User.js';
import { authenticateAccessToken, requireRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();
router.use(authenticateAccessToken, requireRoles(['admin']));

router.get('/', async (req, res, next) => {
  try {
    const users = await User.find().select('-passwordHash -refreshToken').sort({ createdAt: -1 });
    res.json({ users });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { name, username, password, email = '', phone = '', role = 'cashier' } = req.body;
      const passwordHash = await bcrypt.hash(password, 12);
      const user = new User({
        name: name.trim(),
        username: username.toLowerCase().trim(),
        email: email.trim(),
        phone: phone.trim(),
        role: role === 'admin' ? 'admin' : 'cashier',
        active: true,
        passwordHash,
        passwordUpdatedAt: new Date(),
      });
      await user.save();
      res.status(201).json({ user: user.toJSON() });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id',
  [
    param('id').isMongoId().withMessage('Invalid user id'),
    body('name').optional().trim(),
    body('email').optional({ values: 'falsy' }).isEmail().withMessage('Email must be valid'),
    body('role').optional().isIn(['admin', 'cashier']).withMessage('Role must be admin or cashier'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const updates = { ...req.body };
      if (updates.username) updates.username = updates.username.toLowerCase().trim();
      if (updates.name) updates.name = updates.name.trim();
      if (typeof updates.active !== 'undefined') updates.active = Boolean(updates.active);
      const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true }).select('-passwordHash -refreshToken');
      if (!user) return res.status(404).json({ error: 'Staff not found' });
      res.json({ user });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/password',
  [param('id').isMongoId().withMessage('Invalid user id'), body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')],
  validateRequest,
  async (req, res, next) => {
    try {
      const user = await User.findById(req.params.id).select('+passwordHash');
      if (!user) return res.status(404).json({ error: 'Staff not found' });
      user.passwordHash = await bcrypt.hash(req.body.password, 12);
      user.passwordUpdatedAt = new Date();
      await user.save();
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }
);

router.delete('/:id', [param('id').isMongoId().withMessage('Invalid user id')], validateRequest, async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'Staff not found' });
    await user.deleteOne();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
