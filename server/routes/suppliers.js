import express from 'express';
import { body, param } from 'express-validator';
import Supplier from '../models/Supplier.js';
import { authenticateAccessToken, requireRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();

router.get('/', authenticateAccessToken, async (req, res, next) => {
  try {
    const suppliers = await Supplier.find({ active: true }).sort({ name: 1 });
    res.json({ suppliers });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  authenticateAccessToken,
  requireRoles(['admin']),
  [body('name').trim().notEmpty().withMessage('Supplier name is required')],
  validateRequest,
  async (req, res, next) => {
    try {
      const supplier = new Supplier({
        name: req.body.name.trim(),
        email: req.body.email?.trim() || '',
        phone: req.body.phone?.trim() || '',
        address: req.body.address?.trim() || '',
      });
      await supplier.save();
      res.status(201).json({ supplier });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id',
  authenticateAccessToken,
  requireRoles(['admin']),
  [param('id').isMongoId().withMessage('Invalid supplier id')],
  validateRequest,
  async (req, res, next) => {
    try {
      const updates = {
        name: req.body.name?.trim(),
        email: req.body.email?.trim(),
        phone: req.body.phone?.trim(),
        address: req.body.address?.trim(),
        active: req.body.active,
      };
      const supplier = await Supplier.findByIdAndUpdate(req.params.id, updates, { new: true });
      if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
      res.json({ supplier });
    } catch (error) {
      next(error);
    }
  }
);

router.delete('/:id', authenticateAccessToken, requireRoles(['admin']), [param('id').isMongoId().withMessage('Invalid supplier id')], validateRequest, async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
    supplier.active = false;
    await supplier.save();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
