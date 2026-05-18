import express from 'express';
import { body, param, query } from 'express-validator';
import Product from '../models/Product.js';
import AuditLog from '../models/AuditLog.js';
import InventoryLog from '../models/InventoryLog.js';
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
      await Promise.all([
        AuditLog.create({
          userId: req.user.sub,
          userName: req.user.name || req.user.username,
          action: 'PRODUCT_ADD',
          details: `Added product: ${product.name}`,
        }),
        InventoryLog.create({
          productId: product._id,
          userId: req.user.sub,
          action: 'STOCK_ADD',
          quantity: Number(product.quantity || 0),
          reason: 'Initial stock entry',
        }),
      ]);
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
      const current = await Product.findById(req.params.id);
      if (!current) return res.status(404).json({ error: 'Product not found' });

      const updates = {
        ...req.body,
        quantity: req.body.quantity !== undefined ? Number(req.body.quantity) : undefined,
        buyingPrice: req.body.buyingPrice !== undefined ? Number(req.body.buyingPrice) : undefined,
        sellingPrice: req.body.sellingPrice !== undefined ? Number(req.body.sellingPrice) : undefined,
        minStock: req.body.minStock !== undefined ? Number(req.body.minStock) : undefined,
      };
      const cleaned = Object.fromEntries(Object.entries(updates).filter(([, value]) => value !== undefined));
      const previousQuantity = Number(current.quantity || 0);
      current.set(cleaned);
      const product = await current.save();
      const quantityChange = Number(product.quantity || 0) - previousQuantity;
      await AuditLog.create({
        userId: req.user.sub,
        userName: req.user.name || req.user.username,
        action: 'PRODUCT_EDIT',
        details: `Edited product: ${product.name}`,
      });
      if (quantityChange !== 0) {
        await InventoryLog.create({
          productId: product._id,
          userId: req.user.sub,
          action: quantityChange > 0 ? 'STOCK_ADD' : 'STOCK_REMOVE',
          quantity: quantityChange,
          reason: 'Product stock edit',
        });
      }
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
    await AuditLog.create({
      userId: req.user.sub,
      userName: req.user.name || req.user.username,
      action: 'PRODUCT_DELETE',
      details: `Deactivated product: ${product.name}`,
    });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
