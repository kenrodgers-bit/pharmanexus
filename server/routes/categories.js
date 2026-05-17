import express from 'express';
import { body, param } from 'express-validator';
import Category from '../models/Category.js';
import { authenticateAccessToken, requireRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();

router.get('/', authenticateAccessToken, async (req, res, next) => {
  try {
    const categories = await Category.find({ active: true }).sort({ name: 1 });
    res.json({ categories });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  authenticateAccessToken,
  requireRoles(['admin']),
  [body('name').trim().notEmpty().withMessage('Category name is required')],
  validateRequest,
  async (req, res, next) => {
    try {
      const category = new Category({ name: req.body.name.trim(), description: req.body.description?.trim() || '' });
      await category.save();
      res.status(201).json({ category });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id',
  authenticateAccessToken,
  requireRoles(['admin']),
  [param('id').isMongoId().withMessage('Invalid category id')],
  validateRequest,
  async (req, res, next) => {
    try {
      const category = await Category.findByIdAndUpdate(
        req.params.id,
        { name: req.body.name?.trim(), description: req.body.description?.trim(), active: req.body.active },
        { new: true }
      );
      if (!category) return res.status(404).json({ error: 'Category not found' });
      res.json({ category });
    } catch (error) {
      next(error);
    }
  }
);

router.delete('/:id', authenticateAccessToken, requireRoles(['admin']), [param('id').isMongoId().withMessage('Invalid category id')], validateRequest, async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ error: 'Category not found' });
    category.active = false;
    await category.save();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
