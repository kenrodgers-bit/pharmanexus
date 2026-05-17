import express from 'express';
import { body, param } from 'express-validator';
import InventoryLog from '../models/InventoryLog.js';
import Product from '../models/Product.js';
import { authenticateAccessToken, requireRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();

router.get('/', authenticateAccessToken, requireRoles(['admin']), async (_req, res, next) => {
  try {
    const logs = await InventoryLog.find().sort({ createdAt: -1 }).limit(100);
    res.json({ logs });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/adjust',
  authenticateAccessToken,
  requireRoles(['admin']),
  [
    body('productId').isMongoId().withMessage('Valid productId is required'),
    body('quantity').isNumeric().withMessage('Quantity must be numeric'),
    body('reason').trim().notEmpty().withMessage('Reason is required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const product = await Product.findById(req.body.productId);
      if (!product) return res.status(404).json({ error: 'Product not found' });

      const quantity = Number(req.body.quantity);
      product.quantity += quantity;
      await product.save();

      const log = new InventoryLog({
        productId: product._id,
        userId: req.user.sub,
        action: 'ADJUST',
        quantity,
        reason: req.body.reason.trim(),
      });
      await log.save();

      res.json({ product, log });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/:id', authenticateAccessToken, requireRoles(['admin']), [param('id').isMongoId().withMessage('Invalid log id')], validateRequest, async (req, res, next) => {
  try {
    const log = await InventoryLog.findById(req.params.id);
    if (!log) return res.status(404).json({ error: 'Inventory log not found' });
    res.json({ log });
  } catch (error) {
    next(error);
  }
});

export default router;
