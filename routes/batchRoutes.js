const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const auth = require('../middleware/auth');
const { Batch, Product } = require('../models');

// @route   GET api/batches
// @desc    Get all batches with optional filters
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { productId, supplierId, expired, sortBy, sortOrder = 'ASC' } = req.query;

    // Build where clause for filtering
    const whereClause = {};

    if (productId) {
      whereClause.productId = parseInt(productId);
    }

    if (supplierId) {
      whereClause.supplierId = parseInt(supplierId);
    }

    if (expired === 'true') {
      whereClause.expiryDate = { [Op.lt]: new Date() };
    } else if (expired === 'false') {
      whereClause[Op.or] = [
        { expiryDate: { [Op.gt]: new Date() } },
        { expiryDate: null }
      ];
    }

    const order = [];
    if (sortBy) {
      order.push([sortBy, sortOrder.toUpperCase()]);
    } else {
      order.push(['createdAt', 'DESC']);
    }

    const batches = await Batch.findAll({
      where: whereClause,
      include: [{
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'barcode', 'sellingPrice']
      }],
      order: order
    });

    res.json({
      success: true,
      count: batches.length,
      data: batches
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/batches/product/:productId
// @desc    Get all batches for a specific product
// @access  Private
router.get('/product/:productId', auth, async (req, res) => {
  try {
    const productId = parseInt(req.params.productId);
    
    const batches = await Batch.findAll({
      where: { productId },
      include: [{
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'barcode', 'sellingPrice']
      }],
      order: [['createdAt', 'DESC']]
    });

    // Group by selling price for price comparison
    const priceGroups = {};
    batches.forEach(batch => {
      const price = batch.sellingPrice || 'no_price';
      if (!priceGroups[price]) {
        priceGroups[price] = {
          sellingPrice: batch.sellingPrice,
          batches: [],
          totalQuantity: 0
        };
      }
      priceGroups[price].batches.push(batch);
      priceGroups[price].totalQuantity += batch.quantityAvailable;
    });

    res.json({
      success: true,
      data: {
        batches,
        priceGroups
      }
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/batches/expiring-soon
// @desc    Get batches expiring within specified days
// @access  Private
router.get('/expiring-soon', auth, async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + parseInt(days));

    const batches = await Batch.findAll({
      where: {
        expiryDate: {
          [Op.gt]: new Date(),
          [Op.lte]: expiryDate
        }
      },
      include: [{
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'barcode']
      }],
      order: [['expiryDate', 'ASC']]
    });

    res.json({
      success: true,
      count: batches.length,
      data: batches
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/batches/:id
// @desc    Update batch information
// @access  Private
router.put('/:id', auth, async (req, res) => {
  try {
    const batch = await Batch.findByPk(req.params.id);
    if (!batch) {
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }

    const { sellingPrice, location, expiryDate } = req.body;

    // Store previous selling price before updating
    const previousSellingPrice = batch.sellingPrice;

    await batch.update({
      sellingPrice: sellingPrice !== undefined ? sellingPrice : batch.sellingPrice,
      lastSellingPrice: previousSellingPrice || batch.lastSellingPrice,
      location: location !== undefined ? location : batch.location,
      expiryDate: expiryDate !== undefined ? expiryDate : batch.expiryDate
    });

    res.json({
      success: true,
      message: 'Batch updated successfully',
      data: batch
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/batches/price-history/:productId
// @desc    Get price history for a product across batches
// @access  Private
router.get('/price-history/:productId', auth, async (req, res) => {
  try {
    const productId = parseInt(req.params.productId);
    
    const batches = await Batch.findAll({
      where: { productId },
      attributes: ['id', 'batchNumber', 'sellingPrice', 'lastSellingPrice', 'createdAt', 'quantityAvailable'],
      order: [['createdAt', 'ASC']]
    });

    // Calculate price trends
    const priceHistory = batches.map(batch => ({
      batchNumber: batch.batchNumber,
      currentPrice: batch.sellingPrice,
      previousPrice: batch.lastSellingPrice,
      priceDifference: batch.priceDifference,
      priceDifferencePercentage: batch.priceDifferencePercentage,
      quantityAvailable: batch.quantityAvailable,
      date: batch.createdAt
    })).filter(item => item.currentPrice !== null);

    res.json({
      success: true,
      data: priceHistory
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;