const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const auth = require('../middleware/auth');
const { Inventory, Product, Category, User } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');

// @route   GET api/inventory/group-by-price
// @desc    Get inventory grouped by selling price (for batch management)
// @access  Private
router.get('/group-by-price', auth, async (req, res) => {
  try {
    const { category, lowStock } = req.query;
    
    // Raw query to group inventory by product and selling price
    const query = `
      SELECT 
        p.id as product_id,
        p.name as product_name,
        p.barcode,
        p.selling_price,
        p.min_stock_level,
        c.name as category_name,
        SUM(i.quantity) as total_quantity,
        COUNT(DISTINCT b.id) as batch_count,
        STRING_AGG(DISTINCT b.batch_number, ', ') as batch_numbers
      FROM products p
      LEFT JOIN inventory i ON p.id = i.product_id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN batches b ON p.id = b.product_id 
        AND (b.selling_price = p.selling_price OR (b.selling_price IS NULL AND p.selling_price IS NULL))
      WHERE i.quantity > 0
      ${category ? 'AND c.id = ?' : ''}
      GROUP BY p.id, p.name, p.barcode, p.selling_price, p.min_stock_level, c.name
      ORDER BY p.name, p.selling_price
    `;

    const replacements = [];
    if (category) replacements.push(parseInt(category));

    const [results] = await sequelize.query(query, {
      replacements,
      type: sequelize.QueryTypes.SELECT
    });

    let filteredResults = results;
    if (lowStock === 'true') {
      filteredResults = results.filter(item => 
        item.total_quantity <= (item.min_stock_level || 0)
      );
    }

    res.json({
      success: true,
      count: filteredResults.length,
      data: filteredResults
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/inventory
// @desc    Get all inventory items with optional filters
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { product, category, lowStock } = req.query;
    const whereClause = {};
    const productWhere = {};

    if (product) {
      whereClause.productId = parseInt(product);
    }

    if (category) {
      productWhere.categoryId = parseInt(category);
    }

    const inventoryItems = await Inventory.findAll({
      where: whereClause,
      include: [
        {
          model: Product,
          as: 'product',
          where: productWhere,
          attributes: ['id', 'name', 'barcode', 'sellingPrice', 'minStockLevel'],
          include: [
            {
              model: Category,
              as: 'category',
              attributes: ['name']
            }
          ]
        },
        {
          model: User,
          as: 'updatedBy',
          attributes: ['username']
        }
      ]
    });

    let filteredItems = inventoryItems;
    if (lowStock === 'true') {
      filteredItems = inventoryItems.filter(item =>
        item.quantity <= (item.product.minStockLevel || 0)
      );
    }

    res.json({
      success: true,
      count: filteredItems.length,
      data: filteredItems
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/inventory/:id
// @desc    Get inventory item by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const item = await Inventory.findByPk(req.params.id, {
      include: [
        {
          model: Product,
          as: 'product',
          attributes: ['id', 'name', 'barcode', 'sellingPrice', 'minStockLevel']
        }
      ]
    });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found' });
    }

    res.json({
      success: true,
      data: item
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/inventory/product/:productId
// @desc    Get inventory by product ID
// @access  Private
router.get('/product/:productId', auth, async (req, res) => {
  try {
    const item = await Inventory.findOne({
      where: { productId: req.params.productId },
      include: [
        {
          model: Product,
          as: 'product',
          attributes: ['id', 'name', 'barcode', 'sellingPrice', 'minStockLevel']
        }
      ]
    });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found for this product' });
    }

    res.json({
      success: true,
      data: item
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/inventory/adjust
// @desc    Adjust inventory quantity
// @access  Private
router.post('/adjust', auth, [
  body('productId').isInt().withMessage('Product ID is required'),
  body('adjustment').isInt().withMessage('Adjustment quantity is required'),
  body('type').isIn(['add', 'subtract', 'set']).withMessage('Type must be add, subtract, or set')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { productId, adjustment, type } = req.body;
    let inventory = await Inventory.findOne({ where: { productId } });

    if (!inventory) {
      inventory = await Inventory.create({
        productId,
        quantity: 0,
        updatedById: req.user.id
      });
    }

    let newQuantity = inventory.quantity;
    if (type === 'add') newQuantity += adjustment;
    else if (type === 'subtract') newQuantity = Math.max(0, newQuantity - adjustment);
    else if (type === 'set') newQuantity = Math.max(0, adjustment);

    await inventory.update({
      quantity: newQuantity,
      updatedById: req.user.id
    });

    res.json({
      success: true,
      message: 'Inventory adjusted successfully',
      data: inventory
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   DELETE api/inventory/:id
// @desc    Delete inventory item (reset to zero)
// @access  Private (Manager/Admin only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const item = await Inventory.findByPk(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found' });
    }
    await item.update({ quantity: 0, updatedById: req.user.id });
    res.json({ success: true, message: 'Inventory reset to zero' });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;
