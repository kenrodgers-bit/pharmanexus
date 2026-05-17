import express from 'express';
import { body, param, query } from 'express-validator';
import Sale from '../models/Sale.js';
import SaleItem from '../models/SaleItem.js';
import Product from '../models/Product.js';
import AuditLog from '../models/AuditLog.js';
import InventoryLog from '../models/InventoryLog.js';
import User from '../models/User.js';
import { authenticateAccessToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import mongoose from 'mongoose';

const router = express.Router();

router.get(
  '/',
  authenticateAccessToken,
  [
    query('from').optional().isISO8601().withMessage('From date must be a valid ISO date'),
    query('to').optional().isISO8601().withMessage('To date must be a valid ISO date'),
    query('limit').optional().isInt({ min: 1, max: 1000 }).toInt(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const filter = {};
      if (req.user.role !== 'admin') {
        filter.cashierId = req.user.sub;
      }
      const { from, to, limit } = req.query;
      if (from || to) {
        filter.createdAt = {};
        if (from) filter.createdAt.$gte = new Date(from);
        if (to) filter.createdAt.$lte = new Date(to);
      }
      let queryBuilder = Sale.find(filter).sort({ createdAt: -1 }).lean();
      if (limit) queryBuilder = queryBuilder.limit(limit);
      const sales = await queryBuilder;
      res.json({ sales });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/:id', authenticateAccessToken, [param('id').isMongoId().withMessage('Invalid sale id')], validateRequest, async (req, res, next) => {
  try {
    const sale = await Sale.findById(req.params.id).populate('items').lean();
    if (!sale) return res.status(404).json({ error: 'Sale not found' });
    if (req.user.role !== 'admin' && sale.cashierId.toString() !== req.user.sub) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json({ sale });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  authenticateAccessToken,
  [
    body('receiptNumber').trim().notEmpty().withMessage('Receipt number is required'),
    body('items').isArray({ min: 1 }).withMessage('Sale must contain at least one item'),
    body('totalAmount').isNumeric().withMessage('Total amount must be numeric'),
  ],
  validateRequest,
  async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const cashier = await User.findById(req.user.sub);
      const items = req.body.items.map((item) => ({
        productId: item.productId && mongoose.isValidObjectId(item.productId)
          ? new mongoose.Types.ObjectId(item.productId)
          : undefined,
        productName: item.productName,
        unitPrice: Number(item.unitPrice || 0),
        quantity: Number(item.quantity || 0),
        subtotal: Number(item.subtotal || 0),
        unitType: item.unitType || 'unit',
        batchNumber: item.batchNumber || '',
      }));

      const sale = new Sale({
        receiptNumber: req.body.receiptNumber,
        cashierId: req.user.sub,
        cashierName: cashier?.name || req.user.username,
        paymentMethod: req.body.paymentMethod || 'Cash',
        totalAmount: Number(req.body.totalAmount || 0),
        profit: Number(req.body.profit || 0),
        synced: false,
        clientId: req.body.clientId || '',
        status: 'completed',
      });
      await sale.save({ session });

      const saleItems = await Promise.all(
        items.map(async (item) => {
          const saleItem = new SaleItem({ ...item, saleId: sale._id });
          await saleItem.save({ session });
          if (item.productId) {
            await Product.findByIdAndUpdate(
              item.productId,
              { $inc: { quantity: -Math.abs(item.quantity) } },
              { session }
            );
            await InventoryLog.create(
              [
                {
                  productId: item.productId,
                  userId: req.user.sub,
                  action: 'SALE',
                  quantity: -Math.abs(item.quantity),
                  reason: `Sold ${item.quantity} ${item.unitType}`,
                },
              ],
              { session }
            );
          }
          return saleItem._id;
        })
      );

      sale.items = saleItems;
      await sale.save({ session });
      await AuditLog.create(
        [
          {
            userId: req.user.sub,
            userName: cashier?.name || req.user.username,
            action: 'SALE_CREATE',
            details: `Created sale ${req.body.receiptNumber}`,
          },
        ],
        { session }
      );

      await session.commitTransaction();
      session.endSession();
      const result = await Sale.findById(sale._id).populate('items').lean();
      res.status(201).json({ sale: result });
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      next(error);
    }
  }
);

router.post('/sync', async (req, res, next) => {
  try {
    if (process.env.SYNC_API_TOKEN && req.headers['x-sync-token'] !== process.env.SYNC_API_TOKEN) {
      return res.status(401).json({ error: 'Invalid sync token' });
    }
    const { sale, items = [] } = req.body || {};
    if (!sale?.receiptNumber || !Array.isArray(items)) {
      return res.status(400).json({ error: 'Sale receiptNumber and items are required' });
    }

    const existingSale = await Sale.findOne({ receiptNumber: sale.receiptNumber });
    if (existingSale) {
      const saleUpdates = { ...sale };
      if (!mongoose.isValidObjectId(saleUpdates.cashierId)) {
        saleUpdates.cashierLocalId = String(saleUpdates.cashierId || '');
        delete saleUpdates.cashierId;
      }
      existingSale.set({ ...saleUpdates, synced: true, updatedAt: new Date() });
      await existingSale.save();
    } else {
      const newSale = new Sale({
        receiptNumber: sale.receiptNumber,
        cashierId: mongoose.isValidObjectId(sale.cashierId) ? sale.cashierId : undefined,
        cashierLocalId: mongoose.isValidObjectId(sale.cashierId) ? '' : String(sale.cashierId || ''),
        cashierName: sale.cashierName,
        paymentMethod: sale.paymentMethod || 'Cash',
        totalAmount: Number(sale.totalAmount || 0),
        profit: Number(sale.profit || 0),
        synced: true,
        clientId: sale.clientId || '',
      });
      await newSale.save();
      await Promise.all(
        items.map(async (item) => {
          const saleItem = new SaleItem({
            saleId: newSale._id,
            productId: mongoose.isValidObjectId(item.productId) ? item.productId : undefined,
            productName: item.productName,
            quantity: Number(item.quantity || 0),
            unitPrice: Number(item.unitPrice || 0),
            subtotal: Number(item.subtotal || 0),
          });
          await saleItem.save();
        })
      );
    }

    res.json({ ok: true, receiptNumber: sale.receiptNumber });
  } catch (error) {
    next(error);
  }
});

export default router;
