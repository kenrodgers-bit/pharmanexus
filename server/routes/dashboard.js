import express from 'express';
import { authenticateAccessToken, requireRoles } from '../middleware/auth.js';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import { getNairobiDateRange } from '../utils/reporting.js';

const router = express.Router();

router.get('/overview', authenticateAccessToken, requireRoles(['admin']), async (_req, res, next) => {
  try {
    const [stockCount, productCount, salesCount, userCount, lowStock, expiredCount, auditCount] = await Promise.all([
      Product.countDocuments({ active: true }),
      Product.countDocuments(),
      Sale.countDocuments(),
      User.countDocuments({ role: 'cashier' }),
      Product.countDocuments({ quantity: { $lte: 10 }, active: true }),
      Product.countDocuments({ expiryDate: { $lte: new Date() }, active: true }),
      AuditLog.countDocuments(),
    ]);

    res.json({
      stockCount,
      productCount,
      salesCount,
      userCount,
      lowStock,
      expiredCount,
      auditCount,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/cashier', authenticateAccessToken, async (req, res, next) => {
  try {
    const { start, end } = getNairobiDateRange();
    const todayFilter = {
      cashierId: req.user.sub,
      timestamp: { $gte: start, $lte: end },
      status: 'completed',
    };

    const [todaySales, recentSales, lowStockCount] = await Promise.all([
      Sale.find(todayFilter).sort({ timestamp: -1, createdAt: -1 }).lean(),
      Sale.find({ cashierId: req.user.sub }).sort({ timestamp: -1, createdAt: -1 }).limit(8).lean(),
      Product.countDocuments({ active: true, quantity: { $lte: 10 } }),
    ]);

    const totalSales = todaySales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0);
    const cashSales = todaySales.filter((sale) => sale.paymentMethod === 'cash').length;
    const mpesaSales = todaySales.filter((sale) => sale.paymentMethod === 'mpesa').length;

    res.json({
      totalSales,
      transactions: todaySales.length,
      cashSales,
      mpesaSales,
      lowStockCount,
      recentSales,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
