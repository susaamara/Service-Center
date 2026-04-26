const express = require('express');
const router = express.Router();
const { Op, fn, col, literal } = require('sequelize');
const auth = require('../middleware/auth');
const {
  Product,
  Inventory,
  SaleItem,
  Sale,
  GRNItem,
  GRN,
  Batch,
  Supplier,
  StockAdjustment,
  ReturnItem,
  Return,
  Category
} = require('../models');

// @route   GET api/reports/inventory-summary
// @desc    Get inventory summary with valuation
// @access  Private
router.get('/inventory-summary', auth, async (req, res) => {
  try {
    const { category, lowStockThreshold = 10 } = req.query;

    const whereClause = {};
    if (category) {
      whereClause.categoryId = category;
    }

    const inventorySummary = await Product.findAll({
      where: whereClause,
      attributes: [
        'id',
        'name',
        'barcode',
        'sellingPrice',
        'costPrice',
        [fn('COALESCE', col('inventory.quantity'), 0), 'currentStock'],
        [literal(`CASE 
          WHEN COALESCE("inventory"."quantity", 0) <= ${Number(lowStockThreshold)} THEN 'Low'
          WHEN COALESCE("inventory"."quantity", 0) <= ${Number(lowStockThreshold) * 2} THEN 'Medium'
          ELSE 'Good'
        END`), 'stockStatus']
      ],
      include: [
        {
          model: Inventory,
          as: 'inventory',
          attributes: [],
          required: false
        },
        {
          model: Category,
          as: 'category',
          attributes: ['name']
        }
      ],
      order: [[literal('COALESCE("inventory"."quantity", 0)'), 'ASC']]
    });

    // Flatten data and calculate totals
    const flattenedData = inventorySummary.map(item => ({
      ...item.get({ plain: true }),
      category: item.category?.name || 'Uncategorized'
    }));

    const totalProducts = flattenedData.length;
    const lowStockItems = flattenedData.filter(item => item.stockStatus === 'Low').length;
    const totalStockValue = flattenedData.reduce((sum, item) => {
      const stockValue = (item.currentStock || 0) * (item.costPrice || 0);
      return sum + stockValue;
    }, 0);

    res.json({
      success: true,
      summary: {
        totalProducts,
        lowStockItems,
        totalStockValue: parseFloat(totalStockValue.toFixed(2))
      },
      data: flattenedData
    });
  } catch (error) {
    console.error('Inventory Summary Error:', error);
    res.status(500).json({ success: false, message: 'Server Error', error: error.message });
  }
});

// @route   GET api/reports/stock-movement
// @desc    Get stock movement report (inflows vs outflows)
// @access  Private
router.get('/stock-movement', auth, async (req, res) => {
  try {
    const { startDate, endDate, productId } = req.query;

    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = new Date(startDate);
    if (endDate) dateFilter[Op.lte] = new Date(endDate);

    // Get sales data
    const salesQuery = {
      include: [{
        model: SaleItem,
        as: 'items',
        attributes: ['productId', [fn('SUM', col('quantity')), 'totalSold']],
        group: ['productId'],
        where: productId ? { productId: parseInt(productId) } : {}
      }],
      attributes: []
    };

    if (Object.keys(dateFilter).length > 0) {
      salesQuery.where = { createdAt: dateFilter };
    }

    const salesData = await Sale.findAll(salesQuery);

    // Get GRN data
    const grnQuery = {
      include: [{
        model: GRNItem,
        as: 'items',
        attributes: ['productId', [fn('SUM', col('quantityReceived')), 'totalReceived']],
        group: ['productId'],
        where: productId ? { productId: parseInt(productId) } : {}
      }],
      attributes: []
    };

    if (Object.keys(dateFilter).length > 0) {
      grnQuery.where = { receivedDate: dateFilter };
    }

    const grnData = await GRN.findAll(grnQuery);

    // Get adjustment data
    const adjustmentQuery = {
      attributes: [
        'productId',
        [fn('SUM', literal(`CASE WHEN adjustmentType = 'addition' THEN quantity ELSE 0 END`)), 'totalAdded'],
        [fn('SUM', literal(`CASE WHEN adjustmentType = 'deduction' THEN quantity ELSE 0 END`)), 'totalDeducted']
      ],
      group: ['productId'],
      where: {}
    };

    if (productId) adjustmentQuery.where.productId = parseInt(productId);
    if (Object.keys(dateFilter).length > 0) {
      adjustmentQuery.where.adjustmentDate = dateFilter;
    }

    const adjustmentData = await StockAdjustment.findAll(adjustmentQuery);

    // Combine data
    const productMap = new Map();

    // Process sales data
    salesData.forEach(sale => {
      sale.items.forEach(item => {
        if (!productMap.has(item.productId)) {
          productMap.set(item.productId, {
            productId: item.productId,
            totalSold: 0,
            totalReceived: 0,
            totalAdded: 0,
            totalDeducted: 0
          });
        }
        productMap.get(item.productId).totalSold += parseInt(item.dataValues.totalSold);
      });
    });

    // Process GRN data
    grnData.forEach(grn => {
      grn.items.forEach(item => {
        if (!productMap.has(item.productId)) {
          productMap.set(item.productId, {
            productId: item.productId,
            totalSold: 0,
            totalReceived: 0,
            totalAdded: 0,
            totalDeducted: 0
          });
        }
        productMap.get(item.productId).totalReceived += parseInt(item.dataValues.totalReceived);
      });
    });

    // Process adjustment data
    adjustmentData.forEach(adj => {
      if (!productMap.has(adj.productId)) {
        productMap.set(adj.productId, {
          productId: adj.productId,
          totalSold: 0,
          totalReceived: 0,
          totalAdded: 0,
          totalDeducted: 0
        });
      }
      productMap.get(adj.productId).totalAdded += parseInt(adj.dataValues.totalAdded);
      productMap.get(adj.productId).totalDeducted += parseInt(adj.dataValues.totalDeducted);
    });

    // Get product details
    const productIds = Array.from(productMap.keys());
    const products = await Product.findAll({
      where: { id: { [Op.in]: productIds } },
      attributes: ['id', 'name', 'barcode']
    });

    const result = Array.from(productMap.values()).map(item => {
      const product = products.find(p => p.id === item.productId);
      return {
        ...item,
        productName: product ? product.name : 'Unknown Product',
        productBarcode: product ? product.barcode : null,
        netMovement: (item.totalReceived + item.totalAdded) - (item.totalSold + item.totalDeducted)
      };
    });

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/reports/fast-moving-items
// @desc    Get fast-moving vs slow-moving items report
// @access  Private
router.get('/fast-moving-items', auth, async (req, res) => {
  try {
    const { days = 30, limit = 20 } = req.query;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(days));

    const fastMovingItems = await Product.findAll({
      attributes: [
        'id',
        'name',
        'barcode',
        'category',
        'sellingPrice',
        [fn('COALESCE', col('inventory.quantity'), 0), 'currentStock']
      ],
      include: [
        {
          model: Inventory,
          as: 'inventory',
          attributes: [],
          required: false
        },
        {
          model: SaleItem,
          as: 'saleItems',
          attributes: [
            [fn('SUM', col('quantity')), 'totalSold'],
            [fn('SUM', col('totalPrice')), 'totalRevenue']
          ],
          include: [{
            model: Sale,
            as: 'sale',
            attributes: [],
            where: {
              createdAt: { [Op.gte]: cutoffDate }
            }
          }],
          required: false
        }
      ],
      group: ['Product.id', 'inventory.quantity'],
      order: [[fn('SUM', col('saleItems.quantity')), 'DESC']],
      limit: parseInt(limit)
    });

    // Calculate average daily sales
    const result = fastMovingItems.map(item => {
      const totalSold = item.saleItems && item.saleItems[0] ?
        parseInt(item.saleItems[0].dataValues.totalSold) || 0 : 0;
      const avgDailySales = totalSold / parseInt(days);

      return {
        id: item.id,
        name: item.name,
        barcode: item.barcode,
        category: item.category,
        sellingPrice: item.sellingPrice,
        currentStock: item.dataValues.currentStock,
        totalSold,
        totalRevenue: item.saleItems && item.saleItems[0] ?
          parseFloat(item.saleItems[0].dataValues.totalRevenue) || 0 : 0,
        avgDailySales: parseFloat(avgDailySales.toFixed(2)),
        daysOfSupply: item.dataValues.currentStock > 0 ?
          parseFloat((item.dataValues.currentStock / avgDailySales).toFixed(1)) : 0
      };
    });

    res.json({
      success: true,
      period: `${days} days`,
      data: result
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/reports/expiry-report
// @desc    Get expiry tracking report
// @access  Private
router.get('/expiry-report', auth, async (req, res) => {
  try {
    const { daysThreshold = 30 } = req.query;

    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + parseInt(daysThreshold));

    const expiringSoon = await Batch.findAll({
      where: {
        expiryDate: {
          [Op.between]: [now, futureDate]
        },
        quantityAvailable: { [Op.gt]: 0 }
      },
      attributes: [
        'id',
        'batchNumber',
        'expiryDate',
        'quantityAvailable',
        'costPrice'
      ],
      include: [{
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'barcode', 'category']
      }],
      order: [['expiryDate', 'ASC']]
    });

    const expired = await Batch.findAll({
      where: {
        expiryDate: { [Op.lt]: now },
        quantityAvailable: { [Op.gt]: 0 }
      },
      attributes: [
        'id',
        'batchNumber',
        'expiryDate',
        'quantityAvailable',
        'costPrice'
      ],
      include: [{
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'barcode', 'category']
      }],
      order: [['expiryDate', 'ASC']]
    });

    // Calculate values
    const expiringSoonValue = expiringSoon.reduce((sum, batch) =>
      sum + (batch.quantityAvailable * (batch.costPrice || 0)), 0);

    const expiredValue = expired.reduce((sum, batch) =>
      sum + (batch.quantityAvailable * (batch.costPrice || 0)), 0);

    res.json({
      success: true,
      summary: {
        expiringSoonCount: expiringSoon.length,
        expiredCount: expired.length,
        expiringSoonValue: parseFloat(expiringSoonValue.toFixed(2)),
        expiredValue: parseFloat(expiredValue.toFixed(2))
      },
      expiringSoon,
      expired
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/reports/supplier-performance
// @desc    Get supplier performance report
// @access  Private
router.get('/supplier-performance', auth, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const dateFilter = {};
    if (startDate) dateFilter[Op.gte] = new Date(startDate);
    if (endDate) dateFilter[Op.lte] = new Date(endDate);

    const supplierPerformance = await Supplier.findAll({
      attributes: [
        'id',
        'name',
        'contactPerson',
        'email'
      ],
      include: [{
        model: GRN,
        as: 'grns',
        attributes: [
          [fn('COUNT', col('grns.id')), 'totalGRNs'],
          [fn('SUM', col('grns.totalCost')), 'totalSpent'],
          [fn('SUM', col('grns.totalQuantity')), 'totalItemsReceived']
        ],
        where: Object.keys(dateFilter).length > 0 ? { receivedDate: dateFilter } : {},
        required: false
      }],
      group: ['Supplier.id'],
      order: [[fn('SUM', col('grns.totalCost')), 'DESC']]
    });

    const result = supplierPerformance.map(supplier => ({
      id: supplier.id,
      name: supplier.name,
      contactPerson: supplier.contactPerson,
      email: supplier.email,
      totalGRNs: supplier.grns && supplier.grns[0] ?
        parseInt(supplier.grns[0].dataValues.totalGRNs) || 0 : 0,
      totalSpent: supplier.grns && supplier.grns[0] ?
        parseFloat(supplier.grns[0].dataValues.totalSpent) || 0 : 0,
      totalItemsReceived: supplier.grns && supplier.grns[0] ?
        parseInt(supplier.grns[0].dataValues.totalItemsReceived) || 0 : 0
    }));

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/reports/audit-trail
// @desc    Get comprehensive audit trail for stock movements
// @access  Private
router.get('/audit-trail', auth, async (req, res) => {
  try {
    const { startDate, endDate, productId, userId } = req.query;

    const events = [];

    // Get GRN events
    const grnEvents = await GRN.findAll({
      where: startDate || endDate ? {
        receivedDate: {
          ...(startDate && { [Op.gte]: new Date(startDate) }),
          ...(endDate && { [Op.lte]: new Date(endDate) })
        }
      } : {},
      include: [
        {
          model: User,
          as: 'receivedBy',
          attributes: ['id', 'firstName', 'lastName']
        },
        {
          model: Supplier,
          as: 'supplier',
          attributes: ['id', 'name']
        }
      ],
      order: [['receivedDate', 'DESC']]
    });

    grnEvents.forEach(grn => {
      events.push({
        id: `grn-${grn.id}`,
        type: 'goods_received',
        date: grn.receivedDate,
        description: `Goods received from ${grn.supplier.name}`,
        reference: grn.grnNumber,
        user: `${grn.receivedBy.firstName} ${grn.receivedBy.lastName}`,
        productId: null,
        quantity: grn.totalQuantity,
        value: grn.totalCost
      });
    });

    // Get adjustment events
    const adjustmentEvents = await StockAdjustment.findAll({
      where: {
        ...(startDate || endDate ? {
          adjustmentDate: {
            ...(startDate && { [Op.gte]: new Date(startDate) }),
            ...(endDate && { [Op.lte]: new Date(endDate) })
          }
        } : {}),
        ...(productId && { productId: parseInt(productId) }),
        ...(userId && { adjustedById: parseInt(userId) })
      },
      include: [
        {
          model: User,
          as: 'adjustedBy',
          attributes: ['id', 'firstName', 'lastName']
        },
        {
          model: Product,
          as: 'product',
          attributes: ['id', 'name']
        }
      ],
      order: [['adjustmentDate', 'DESC']]
    });

    adjustmentEvents.forEach(adj => {
      events.push({
        id: `adj-${adj.id}`,
        type: `adjustment_${adj.adjustmentType}`,
        date: adj.adjustmentDate,
        description: `Stock ${adj.adjustmentType}: ${adj.reason}`,
        reference: adj.referenceNumber,
        user: `${adj.adjustedBy.firstName} ${adj.adjustedBy.lastName}`,
        productId: adj.productId,
        productName: adj.product.name,
        quantity: adj.quantity,
        value: adj.totalValue
      });
    });

    // Sort all events by date
    events.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({
      success: true,
      count: events.length,
      data: events
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;