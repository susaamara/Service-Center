const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { Op } = require('sequelize');
const { Warehouse, WarehouseStock, Product, Batch, Inventory } = require('../models');
const { body, validationResult } = require('express-validator');
const { sequelize } = require('../config/database');

// Get all warehouses (with hierarchical structure when possible)
router.get('/', auth, async (req, res) => {
  try {
    let warehouses;
    try {
      warehouses = await Warehouse.findAll({
        include: [
          { model: Warehouse, as: 'subWarehouses', required: false },
          { model: Warehouse, as: 'parentWarehouse', required: false }
        ],
        order: [['name', 'ASC']]
      });
    } catch (includeErr) {
      console.error('Warehouses GET with include failed, falling back to flat list:', includeErr.message || includeErr);
      warehouses = await Warehouse.findAll({ order: [['name', 'ASC']] });
    }
    res.json({ success: true, data: warehouses });
  } catch (error) {
    console.error('Error fetching warehouses:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Create new warehouse
router.post('/', auth, [
  body('name').notEmpty().trim().withMessage('Warehouse name is required'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  try {
    const { name, location, type, parentId } = req.body;
    const warehouse = await Warehouse.create({
      name,
      location,
      type,
      parentId: parentId || null
    });
    res.json({ success: true, data: warehouse, message: 'Warehouse created successfully' });
  } catch (error) {
    console.error('Error creating warehouse:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Update warehouse
router.put('/:id', auth, [
  body('name').notEmpty().trim().withMessage('Warehouse name is required'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  try {
    const { name, location, type, parentId } = req.body;
    const warehouse = await Warehouse.findByPk(req.params.id);
    
    if (!warehouse) {
      return res.status(404).json({ success: false, message: 'Warehouse not found' });
    }

    // Prevent circular dependency
    if (parentId && parseInt(parentId) === warehouse.id) {
      return res.status(400).json({ success: false, message: 'Cannot set warehouse as its own parent' });
    }

    await warehouse.update({
      name,
      location,
      type,
      parentId: parentId || null
    });

    res.json({ success: true, data: warehouse, message: 'Warehouse updated successfully' });
  } catch (error) {
    console.error('Error updating warehouse:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Delete warehouse
router.delete('/:id', auth, async (req, res) => {
  try {
    const warehouse = await Warehouse.findByPk(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ success: false, message: 'Warehouse not found' });
    }

    // Check if it has stock
    const stockCount = await WarehouseStock.count({ where: { warehouseId: warehouse.id, quantity: { [require('sequelize').Op.gt]: 0 } } });
    if (stockCount > 0) {
      return res.status(400).json({ success: false, message: 'Cannot delete warehouse with existing stock' });
    }

    await warehouse.destroy();
    res.json({ success: true, message: 'Warehouse deleted successfully' });
  } catch (error) {
    console.error('Error deleting warehouse:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Stock by Warehouse report - filter by warehouse and/or lowStock
router.get('/stock-report', auth, async (req, res) => {
  try {
    const { warehouseId, lowStock } = req.query;
    const whereClause = {};
    if (warehouseId) whereClause.warehouseId = parseInt(warehouseId);

    const stock = await WarehouseStock.findAll({
      where: Object.keys(whereClause).length ? whereClause : undefined,
      include: [
        { model: Warehouse, as: 'warehouse', attributes: ['id', 'name', 'location', 'type'] },
        { model: Product, as: 'product', attributes: ['id', 'name', 'barcode', 'minStockLevel', 'sellingPrice'] },
        { model: Batch, as: 'batch', attributes: ['id', 'batchNumber'] }
      ]
    });

    let result = stock.map(s => s.get({ plain: true }));
    if (lowStock === 'true') {
      result = result.filter(s => parseFloat(s.quantity) <= (parseFloat(s.product?.minStockLevel) || 0));
    }
    res.json({ success: true, data: result, count: result.length });
  } catch (error) {
    console.error('Error fetching stock report:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get stock by warehouse (with optional lowStock filter)
router.get('/:id/stock', auth, async (req, res) => {
  try {
    const { lowStock } = req.query;
    const stock = await WarehouseStock.findAll({
      where: { warehouseId: req.params.id },
      include: [
        { model: Product, as: 'product', attributes: ['id', 'name', 'barcode', 'minStockLevel'] },
        { model: Batch, as: 'batch', attributes: ['id', 'batchNumber'] }
      ]
    });
    let result = stock.map(s => s.get({ plain: true }));
    if (lowStock === 'true') {
      result = result.filter(s => parseFloat(s.quantity) <= (parseFloat(s.product?.minStockLevel) || 0));
    }
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error fetching warehouse stock:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Transfer stock between warehouses
router.post('/transfer', auth, [
  body('sourceWarehouseId').notEmpty().withMessage('Source warehouse is required'),
  body('destinationWarehouseId').notEmpty().withMessage('Destination warehouse is required'),
  body('items').isArray().withMessage('Items must be an array'),
  body('items.*.productId').notEmpty().withMessage('Product ID is required'),
  body('items.*.quantity').isFloat({ min: 0.001 }).withMessage('Quantity must be greater than 0')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { sourceWarehouseId, destinationWarehouseId, items, notes } = req.body;

  if (sourceWarehouseId === destinationWarehouseId) {
    return res.status(400).json({ success: false, message: 'Source and destination warehouses cannot be the same' });
  }

  const t = await sequelize.transaction();

  try {
    for (const item of items) {
      const { productId, batchId, quantity } = item;

      // Check source stock
      const sourceStock = await WarehouseStock.findOne({
        where: {
          warehouseId: sourceWarehouseId,
          productId,
          batchId: batchId || null
        },
        transaction: t
      });

      if (!sourceStock || parseFloat(sourceStock.quantity) < parseFloat(quantity)) {
        throw new Error(`Insufficient stock for product ID ${productId} in source warehouse`);
      }

      // Deduct from source
      await sourceStock.decrement('quantity', { by: quantity, transaction: t });

      // Add to destination
      const [destStock] = await WarehouseStock.findOrCreate({
        where: {
          warehouseId: destinationWarehouseId,
          productId,
          batchId: batchId || null
        },
        defaults: {
          quantity: 0
        },
        transaction: t
      });

      await destStock.increment('quantity', { by: quantity, transaction: t });
    }

    await t.commit();
    res.json({ success: true, message: 'Stock transferred successfully' });
  } catch (error) {
    await t.rollback();
    console.error('Error transferring stock:', error);
    res.status(400).json({ success: false, message: error.message || 'Transfer failed' });
  }
});

module.exports = router;
