const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const auth = require('../middleware/auth');
const { Return, ReturnItem, Sale, Product, Batch, User } = require('../models');
const { sequelize } = require('../config/database');

// @route   GET api/returns
// @desc    Get all returns with optional filters
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { 
      returnType, 
      status, 
      startDate, 
      endDate, 
      customerName,
      returnNumber
    } = req.query;

    // Build where clause for filtering
    const whereClause = {};

    if (returnNumber) {
      whereClause.returnNumber = { [Op.like]: `%${returnNumber}%` };
    }

    if (returnType) {
      whereClause.returnType = returnType;
    }

    if (status) {
      whereClause.status = status;
    }

    if (customerName) {
      whereClause.customerName = { [Op.like]: `%${customerName}%` };
    }

    if (startDate || endDate) {
      whereClause.returnDate = {};
      if (startDate) {
        whereClause.returnDate[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        whereClause.returnDate[Op.lte] = new Date(endDate);
      }
    }

    const returns = await Return.findAll({
      where: whereClause,
      include: [
        {
          model: Sale,
          as: 'sale',
          attributes: ['id', 'saleNumber', 'totalAmount'],
          required: false
        },
        {
          model: User,
          as: 'processedBy',
          attributes: ['id', 'firstName', 'lastName', 'username'],
          required: false
        },
        {
          model: ReturnItem,
          as: 'items',
          include: [{
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'barcode']
          }]
        }
      ],
      order: [['returnDate', 'DESC'], ['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      count: returns.length,
      data: returns
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/returns/:id
// @desc    Get return by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const returnRecord = await Return.findByPk(req.params.id, {
      include: [
        {
          model: Sale,
          as: 'sale',
          attributes: ['id', 'saleNumber', 'totalAmount', 'createdAt'],
          required: false
        },
        {
          model: User,
          as: 'processedBy',
          attributes: ['id', 'firstName', 'lastName', 'username'],
          required: false
        },
        {
          model: ReturnItem,
          as: 'items',
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['id', 'name', 'barcode', 'sellingPrice']
            },
            {
              model: Batch,
              as: 'batch',
              attributes: ['id', 'batchNumber', 'expiryDate'],
              required: false
            }
          ]
        }
      ]
    });

    if (!returnRecord) {
      return res.status(404).json({ success: false, message: 'Return not found' });
    }

    res.json({
      success: true,
      data: returnRecord
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/returns/customer
// @desc    Process customer return
// @access  Private
router.post('/customer', auth, [
  body('saleId').optional().isInt({ min: 1 }).withMessage('Sale ID must be a positive integer'),
  body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
  body('items.*.productId').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  body('items.*.unitPrice').isFloat({ min: 0 }).withMessage('Unit price must be a positive number')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const {
      saleId,
      customerId,
      customerName,
      items,
      refundMethod,
      reason,
      notes
    } = req.body;

    // Validate sale exists if provided
    let sale = null;
    if (saleId) {
      sale = await Sale.findByPk(saleId);
      if (!sale) {
        return res.status(404).json({ success: false, message: 'Sale not found' });
      }
    }

    // Validate all products exist
    const productIds = items.map(item => item.productId);
    const products = await Product.findAll({
      where: {
        id: {
          [Op.in]: productIds
        }
      }
    });

    if (products.length !== productIds.length) {
      return res.status(404).json({ success: false, message: 'One or more products not found' });
    }

    // Generate return number
    const returnNumber = `RET-${Date.now()}`;

    // Calculate totals
    let totalItems = items.length;
    let totalQuantity = 0;
    let refundAmount = 0;

    for (const item of items) {
      totalQuantity += item.quantity;
      refundAmount += item.quantity * item.unitPrice;
    }

    // Use transaction to ensure data consistency
    const result = await sequelize.transaction(async (t) => {
      // Create the return record
      const newReturn = await Return.create({
        returnNumber,
        saleId: saleId || null,
        customerId: customerId || null,
        customerName: customerName || null,
        returnType: 'customer_return',
        totalItems,
        totalQuantity,
        refundAmount,
        refundMethod: refundMethod || null,
        status: 'processed',
        processedById: req.user.id,
        processedAt: new Date(),
        reason: reason || null,
        notes: notes || null
      }, { transaction: t });

      // Process return items and update inventory
      for (const itemData of items) {
        const product = products.find(p => p.id === itemData.productId);
        
        // Create return item
        const returnItem = await ReturnItem.create({
          returnId: newReturn.id,
          productId: itemData.productId,
          batchId: itemData.batchId || null,
          quantity: itemData.quantity,
          unitPrice: itemData.unitPrice,
          totalPrice: itemData.quantity * itemData.unitPrice,
          reason: itemData.reason || null,
          condition: itemData.condition || 'good',
          restock: itemData.restock !== undefined ? itemData.restock : true,
          notes: itemData.itemNotes || null
        }, { transaction: t });

        // Restock inventory if requested
        if (returnItem.restock) {
          const inventory = await product.getInventory({ transaction: t });
          if (inventory) {
            await inventory.increment('quantity', { by: itemData.quantity, transaction: t });
            await inventory.update({ updatedById: req.user.id }, { transaction: t });
          } else {
            await product.createInventory({
              quantity: itemData.quantity,
              updatedById: req.user.id
            }, { transaction: t });
          }

          // Update batch quantity if applicable
          if (itemData.batchId) {
            const batch = await Batch.findByPk(itemData.batchId, { transaction: t });
            if (batch) {
              await batch.increment('quantityAvailable', { by: itemData.quantity, transaction: t });
            }
          }
        }
      }

      return newReturn;
    });

    // Fetch the complete return with items
    const completeReturn = await Return.findByPk(result.id, {
      include: [
        {
          model: Sale,
          as: 'sale',
          attributes: ['id', 'saleNumber'],
          required: false
        },
        {
          model: User,
          as: 'processedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: ReturnItem,
          as: 'items',
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['id', 'name', 'barcode']
            },
            {
              model: Batch,
              as: 'batch',
              attributes: ['id', 'batchNumber'],
              required: false
            }
          ]
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Customer return processed successfully',
      data: completeReturn
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/returns/supplier
// @desc    Process supplier return
// @access  Private
router.post('/supplier', auth, [
  body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
  body('items.*.productId').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const {
      items,
      reason,
      notes
    } = req.body;

    // Validate all products exist
    const productIds = items.map(item => item.productId);
    const products = await Product.findAll({
      where: {
        id: {
          [Op.in]: productIds
        }
      }
    });

    if (products.length !== productIds.length) {
      return res.status(404).json({ success: false, message: 'One or more products not found' });
    }

    // Generate return number
    const returnNumber = `SUP-RET-${Date.now()}`;

    // Calculate totals
    let totalItems = items.length;
    let totalQuantity = 0;

    for (const item of items) {
      totalQuantity += item.quantity;
    }

    // Use transaction to ensure data consistency
    const result = await sequelize.transaction(async (t) => {
      // Create the return record
      const newReturn = await Return.create({
        returnNumber,
        returnType: 'supplier_return',
        totalItems,
        totalQuantity,
        refundAmount: 0, // Supplier returns typically don't involve refunds
        status: 'processed',
        processedById: req.user.id,
        processedAt: new Date(),
        reason: reason || null,
        notes: notes || null
      }, { transaction: t });

      // Process return items and reduce inventory
      for (const itemData of items) {
        const product = products.find(p => p.id === itemData.productId);
        
        // Create return item
        const returnItem = await ReturnItem.create({
          returnId: newReturn.id,
          productId: itemData.productId,
          batchId: itemData.batchId || null,
          quantity: itemData.quantity,
          unitPrice: 0, // Supplier returns don't have unit price
          totalPrice: 0,
          reason: itemData.reason || null,
          condition: itemData.condition || 'defective',
          restock: false, // Don't restock defective items
          notes: itemData.itemNotes || null
        }, { transaction: t });

        // Reduce inventory
        const inventory = await product.getInventory({ transaction: t });
        if (inventory) {
          await inventory.decrement('quantity', { by: itemData.quantity, transaction: t });
          await inventory.update({ updatedById: req.user.id }, { transaction: t });
        }

        // Update batch quantity if applicable
        if (itemData.batchId) {
          const batch = await Batch.findByPk(itemData.batchId, { transaction: t });
          if (batch) {
            await batch.decrement('quantityAvailable', { by: itemData.quantity, transaction: t });
          }
        }
      }

      return newReturn;
    });

    // Fetch the complete return with items
    const completeReturn = await Return.findByPk(result.id, {
      include: [
        {
          model: User,
          as: 'processedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: ReturnItem,
          as: 'items',
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['id', 'name', 'barcode']
            },
            {
              model: Batch,
              as: 'batch',
              attributes: ['id', 'batchNumber'],
              required: false
            }
          ]
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Supplier return processed successfully',
      data: completeReturn
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/returns/:id
// @desc    Update a return
// @access  Private
router.put('/:id', auth, async (req, res) => {
  try {
    const returnRecord = await Return.findByPk(req.params.id);
    if (!returnRecord) {
      return res.status(404).json({ success: false, message: 'Return not found' });
    }

    const { status, refundMethod, notes } = req.body;

    const updateFields = {};
    if (status !== undefined) updateFields.status = status;
    if (refundMethod !== undefined) updateFields.refundMethod = refundMethod;
    if (notes !== undefined) updateFields.notes = notes;

    await returnRecord.update(updateFields);

    res.json({
      success: true,
      message: 'Return updated successfully',
      data: await Return.findByPk(returnRecord.id, {
        include: [
          { model: Sale, as: 'sale' },
          { model: User, as: 'processedBy' },
          { model: ReturnItem, as: 'items' }
        ]
      })
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;