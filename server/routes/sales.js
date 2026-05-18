import express from 'express';
import { body, param, query } from 'express-validator';
import mongoose from 'mongoose';
import Sale from '../models/Sale.js';
import SaleItem from '../models/SaleItem.js';
import Product from '../models/Product.js';
import AuditLog from '../models/AuditLog.js';
import InventoryLog from '../models/InventoryLog.js';
import User from '../models/User.js';
import { authenticateAccessToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

const router = express.Router();

const requestError = (message, status = 400) => Object.assign(new Error(message), { status });

const normalizePaymentMethod = (method = 'cash') => {
  const value = String(method).toLowerCase().replace('-', '');
  return value === 'mpesa' ? 'mpesa' : 'cash';
};

const getSaleTimestamp = (payload, allowClientTimestamp = false) => {
  if (!allowClientTimestamp) return new Date();
  const raw = payload.timestamp || payload.createdAt;
  const parsed = raw ? new Date(raw) : new Date();
  if (Number.isNaN(parsed.getTime())) return new Date();
  const now = new Date();
  return parsed > now ? now : parsed;
};

const serializeMongoDoc = (doc) => {
  if (!doc || typeof doc !== 'object') return doc;
  const output = { ...doc };
  if (output._id) {
    output.id = output._id.toString();
    delete output._id;
  }
  delete output.__v;
  return output;
};

const serializeSale = (sale) => {
  const output = serializeMongoDoc(sale);
  if (Array.isArray(output?.items)) {
    output.items = output.items.map((item) => (item?._id ? serializeMongoDoc(item) : item));
  }
  return output;
};

async function createTrustedSale({ payload, user, session, synced = true, allowClientTimestamp = false }) {
  const receiptNumber = String(payload.receiptNumber || '').trim();
  if (!receiptNumber) throw requestError('Receipt number is required');
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw requestError('Sale must contain at least one item');
  }

  const existingSale = await Sale.findOne({ receiptNumber }).session(session);
  if (existingSale) {
    if (user.role !== 'admin' && existingSale.cashierId?.toString() !== user.sub) {
      throw requestError('Receipt number is already used', 409);
    }
    return existingSale;
  }

  const itemQuantities = new Map();
  payload.items.forEach((item) => {
    if (!mongoose.isValidObjectId(item.productId)) {
      throw requestError('Every sale item must reference a valid product');
    }
    const quantity = Number(item.quantity || 0);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw requestError('Sale item quantity must be greater than zero');
    }
    const productId = String(item.productId);
    itemQuantities.set(productId, (itemQuantities.get(productId) || 0) + quantity);
  });

  const productIds = [...itemQuantities.keys()];
  const products = await Product.find({ _id: { $in: productIds }, active: true }).session(session);
  const productMap = new Map(products.map((product) => [product._id.toString(), product]));
  if (products.length !== productIds.length) {
    throw requestError('One or more products are unavailable', 409);
  }

  const saleItemsPayload = productIds.map((productId) => {
    const product = productMap.get(productId);
    const quantity = itemQuantities.get(productId);
    if (Number(product.quantity || 0) < quantity) {
      throw requestError(`${product.name} has only ${product.quantity} ${product.unitType || 'unit'} left`, 409);
    }
    const unitPrice = Number(product.sellingPrice || 0);
    const buyingPrice = Number(product.buyingPrice || 0);
    return {
      product,
      item: {
        productId: product._id,
        productName: product.name,
        unitPrice,
        quantity,
        subtotal: unitPrice * quantity,
        unitType: product.unitType || 'unit',
        batchNumber: product.batchNumber || '',
      },
      profit: (unitPrice - buyingPrice) * quantity,
    };
  });

  const cashier = await User.findById(user.sub).session(session);
  if (!cashier || !cashier.active) throw requestError('Cashier account is inactive', 403);

  const sale = new Sale({
    receiptNumber,
    cashierId: user.sub,
    cashierName: cashier.name || user.name || user.username,
    paymentMethod: normalizePaymentMethod(payload.paymentMethod),
    totalAmount: saleItemsPayload.reduce((sum, entry) => sum + entry.item.subtotal, 0),
    profit: saleItemsPayload.reduce((sum, entry) => sum + entry.profit, 0),
    synced,
    clientId: payload.clientId || '',
    timestamp: getSaleTimestamp(payload, allowClientTimestamp),
    status: 'completed',
  });
  await sale.save({ session });

  const saleItemIds = [];
  for (const entry of saleItemsPayload) {
    const update = await Product.updateOne(
      { _id: entry.product._id, quantity: { $gte: entry.item.quantity }, active: true },
      { $inc: { quantity: -entry.item.quantity } },
      { session }
    );
    if (update.modifiedCount !== 1) {
      throw requestError(`${entry.product.name} stock changed. Reload products and try again.`, 409);
    }

    const saleItem = new SaleItem({ ...entry.item, saleId: sale._id });
    await saleItem.save({ session });
    saleItemIds.push(saleItem._id);

    await InventoryLog.create(
      [
        {
          productId: entry.product._id,
          userId: user.sub,
          action: 'SALE',
          quantity: -entry.item.quantity,
          reason: `Sold ${entry.item.quantity} ${entry.item.unitType}`,
        },
      ],
      { session }
    );
  }

  sale.items = saleItemIds;
  await sale.save({ session });

  await AuditLog.create(
    [
      {
        userId: user.sub,
        userName: sale.cashierName,
        action: synced ? 'SALE_CREATE' : 'SALE_SYNC',
        details: `Created sale ${receiptNumber}`,
      },
    ],
    { session }
  );

  return sale;
}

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
        filter.timestamp = {};
        if (from) filter.timestamp.$gte = new Date(from);
        if (to) filter.timestamp.$lte = new Date(to);
      }
      let queryBuilder = Sale.find(filter).sort({ timestamp: -1, createdAt: -1 }).lean();
      if (limit) queryBuilder = queryBuilder.limit(limit);
      const sales = (await queryBuilder).map(serializeSale);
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
    if (req.user.role !== 'admin' && sale.cashierId?.toString() !== req.user.sub) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json({ sale: serializeSale(sale) });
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
    body('items.*.productId').isMongoId().withMessage('Each item must reference a product'),
    body('items.*.quantity').isFloat({ gt: 0 }).withMessage('Each item quantity must be greater than zero'),
  ],
  validateRequest,
  async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const sale = await createTrustedSale({ payload: req.body, user: req.user, session, synced: true });
      await session.commitTransaction();
      const result = await Sale.findById(sale._id).populate('items').lean();
      res.status(201).json({ sale: serializeSale(result) });
    } catch (error) {
      await session.abortTransaction();
      next(error);
    } finally {
      session.endSession();
    }
  }
);

router.post('/sync', authenticateAccessToken, async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const { sale, items = [] } = req.body || {};
    if (!sale?.receiptNumber || !Array.isArray(items)) {
      return res.status(400).json({ error: 'Sale receiptNumber and items are required' });
    }

    session.startTransaction();
    const result = await createTrustedSale({
      payload: { ...sale, items },
      user: req.user,
      session,
      synced: true,
      allowClientTimestamp: true,
    });
    await session.commitTransaction();
    res.json({ ok: true, receiptNumber: result.receiptNumber, saleId: result._id.toString() });
  } catch (error) {
    await session.abortTransaction();
    next(error);
  } finally {
    session.endSession();
  }
});

export default router;
