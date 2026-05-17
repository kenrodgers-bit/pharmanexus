import express from 'express';
import { body, param, query } from 'express-validator';
import Product from '../models/Product.js';
import { authenticateAccessToken, requireRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();

router.get('/', authenticateAccessToken, [query('search').optional().trim()], validateRequest, async (req, res, next) => {
  try {
    const search = req.query.search?.trim();
    const filter = { active: true };
    if (search) {
      filter.$text = { $search: search };
    }
    const products = await Product.find(filter).sort({ name: 1 });
    res.json({ products });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', authenticateAccessToken, [param('id').isMongoId().withMessage('Invalid product id')], validateRequest, async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ product });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  authenticateAccessToken,
  requireRoles(['admin']),
  [
    body('name').trim().notEmpty().withMessage('Product name is required'),
    body('sellingPrice').isNumeric().withMessage('Selling price must be a number'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const payload = {
        name: req.body.name.trim(),
        category: req.body.category?.trim() || '',
        sku: req.body.sku?.trim() || '',
        buyingPrice: Number(req.body.buyingPrice || 0),
        sellingPrice: Number(req.body.sellingPrice || 0),
        quantity: Number(req.body.quantity || 0),
        unitType: req.body.unitType || 'unit',
        unitsPerStrip: Number(req.body.unitsPerStrip || 1),
        stripsPerBox: Number(req.body.stripsPerBox || 1),
        expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : undefined,
        batchNumber: req.body.batchNumber?.trim() || '',
        supplier: req.body.supplier?.trim() || '',
        minStock: Number(req.body.minStock || 10),
        active: req.body.active !== false,
      };
      const product = new Product(payload);
      await product.save();
      res.status(201).json({ product });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id',
  authenticateAccessToken,
  requireRoles(['admin']),
  [param('id').isMongoId().withMessage('Invalid product id')],
  validateRequest,
  async (req, res, next) => {
    try {
      const updates = {
        ...req.body,
        quantity: req.body.quantity !== undefined ? Number(req.body.quantity) : undefined,
        buyingPrice: req.body.buyingPrice !== undefined ? Number(req.body.buyingPrice) : undefined,
        sellingPrice: req.body.sellingPrice !== undefined ? Number(req.body.sellingPrice) : undefined,
        minStock: req.body.minStock !== undefined ? Number(req.body.minStock) : undefined,
      };
      const cleaned = Object.fromEntries(Object.entries(updates).filter(([, value]) => value !== undefined));
      const product = await Product.findByIdAndUpdate(req.params.id, cleaned, { new: true });
      if (!product) return res.status(404).json({ error: 'Product not found' });
      res.json({ product });
    } catch (error) {
      next(error);
    }
  }
);

router.delete('/:id', authenticateAccessToken, requireRoles(['admin']), [param('id').isMongoId().withMessage('Invalid product id')], validateRequest, async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    product.active = false;
    await product.save();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
