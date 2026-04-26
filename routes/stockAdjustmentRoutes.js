const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const auth = require('../middleware/auth');
const { StockAdjustment, Product, Batch, User } = require('../models');
const { sequelize } = require('../config/database');

// @route   GET api/stock-adjustments
// @desc    Get all stock adjustments with optional filters
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { 
      product, 
      reason, 
      adjustmentType, 
      startDate, 
      endDate, 
      approved 
    } = req.query;

    // Build where clause for filtering
    const whereClause = {};

    if (product) {
      whereClause.productId = parseInt(product);
    }

    if (reason) {
      whereClause.reason = reason;
    }

    if (adjustmentType) {
      whereClause.adjustmentType = adjustmentType;
    }

    if (approved !== undefined) {
      whereClause.isApproved = approved === 'true';
    }

    if (startDate || endDate) {
      whereClause.adjustmentDate = {};
      if (startDate) {
        whereClause.adjustmentDate[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        whereClause.adjustmentDate[Op.lte] = new Date(endDate);
      }
    }

    const adjustments = await StockAdjustment.findAll({
      where: whereClause,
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
        },
        {
          model: User,
          as: 'adjustedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: User,
          as: 'approvedBy',
          attributes: ['id', 'firstName', 'lastName', 'username'],
          required: false
        }
      ],
      order: [['adjustmentDate', 'DESC'], ['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      count: adjustments.length,
      data: adjustments
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/stock-adjustments/:id
// @desc    Get stock adjustment by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const adjustment = await StockAdjustment.findByPk(req.params.id, {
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
        },
        {
          model: User,
          as: 'adjustedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: User,
          as: 'approvedBy',
          attributes: ['id', 'firstName', 'lastName', 'username'],
          required: false
        }
      ]
    });

    if (!adjustment) {
      return res.status(404).json({ success: false, message: 'Stock adjustment not found' });
    }

    res.json({
      success: true,
      data: adjustment
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/stock-adjustments
// @desc    Create a new stock adjustment
// @access  Private
router.post('/', auth, [
  body('productId').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('adjustmentType').isIn(['addition', 'deduction', 'correction']).withMessage('Invalid adjustment type'),
  body('reason').isIn([
    'damage', 'theft', 'expiry', 'barcode_error', 'supplier_return',
    'customer_return', 'physical_count', 'promotion', 'write_off', 'other'
  ]).withMessage('Invalid reason'),
  body('quantity').isInt({ min: 1 }).withMessage('Quantity must be a positive integer')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const {
      productId,
      batchId,
      adjustmentType,
      reason,
      quantity,
      unitCost,
      referenceNumber,
      notes
    } = req.body;

    // Validate product exists
    const product = await Product.findByPk(productId);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Validate batch exists if provided
    let batch = null;
    if (batchId) {
      batch = await Batch.findByPk(batchId);
      if (!batch) {
        return res.status(404).json({ success: false, message: 'Batch not found' });
      }
      if (batch.productId !== productId) {
        return res.status(400).json({ success: false, message: 'Batch does not belong to this product' });
      }
    }

    // Get current inventory quantity
    const inventory = await product.getInventory();
    const currentQuantity = inventory ? inventory.quantity : 0;
    
    let newQuantity;
    if (adjustmentType === 'addition') {
      newQuantity = currentQuantity + quantity;
    } else {
      newQuantity = currentQuantity - quantity;
      if (newQuantity < 0) {
        return res.status(400).json({ 
          success: false, 
          message: 'Insufficient stock for deduction' 
        });
      }
    }

    // Use transaction to ensure data consistency
    const result = await sequelize.transaction(async (t) => {
      // Create the adjustment record
      const adjustment = await StockAdjustment.create({
        productId,
        batchId: batchId || null,
        adjustmentType,
        reason,
        quantity,
        previousQuantity: currentQuantity,
        newQuantity,
        unitCost: unitCost || null,
        totalValue: unitCost ? quantity * unitCost : null,
        adjustedById: req.user.id,
        referenceNumber: referenceNumber || null,
        notes: notes || null,
        isApproved: false // Requires approval
      }, { transaction: t });

      // Update inventory
      if (inventory) {
        if (adjustmentType === 'addition') {
          await inventory.increment('quantity', { by: quantity, transaction: t });
        } else {
          await inventory.decrement('quantity', { by: quantity, transaction: t });
        }
        await inventory.update({ updatedById: req.user.id }, { transaction: t });
      } else {
        // Create inventory record if it doesn't exist
        await product.createInventory({
          quantity: adjustmentType === 'addition' ? quantity : -quantity,
          updatedById: req.user.id
        }, { transaction: t });
      }

      // Update batch quantity if applicable
      if (batch) {
        if (adjustmentType === 'addition') {
          await batch.increment('quantityAvailable', { by: quantity, transaction: t });
        } else {
          await batch.decrement('quantityAvailable', { by: quantity, transaction: t });
        }
      }

      return adjustment;
    });

    // Fetch complete adjustment with associations
    const completeAdjustment = await StockAdjustment.findByPk(result.id, {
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
        },
        {
          model: User,
          as: 'adjustedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Stock adjustment created successfully (requires approval)',
      data: completeAdjustment
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/stock-adjustments/:id/approve
// @desc    Approve a stock adjustment
// @access  Private (Admin/Manager)
router.put('/:id/approve', auth, async (req, res) => {
  try {
    const adjustment = await StockAdjustment.findByPk(req.params.id);
    if (!adjustment) {
      return res.status(404).json({ success: false, message: 'Stock adjustment not found' });
    }

    if (adjustment.isApproved) {
      return res.status(400).json({ success: false, message: 'Adjustment is already approved' });
    }

    await adjustment.update({
      isApproved: true,
      approvedById: req.user.id,
      approvedAt: new Date()
    });

    // Fetch complete adjustment with associations
    const approvedAdjustment = await StockAdjustment.findByPk(adjustment.id, {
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
        },
        {
          model: User,
          as: 'adjustedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: User,
          as: 'approvedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        }
      ]
    });

    res.json({
      success: true,
      message: 'Stock adjustment approved successfully',
      data: approvedAdjustment
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/stock-adjustments/:id/reject
// @desc    Reject a stock adjustment (reverse the changes)
// @access  Private (Admin/Manager)
router.put('/:id/reject', auth, async (req, res) => {
  try {
    const adjustment = await StockAdjustment.findByPk(req.params.id, {
      include: [{ model: Product, as: 'product' }]
    });
    
    if (!adjustment) {
      return res.status(404).json({ success: false, message: 'Stock adjustment not found' });
    }

    if (adjustment.isApproved) {
      return res.status(400).json({ success: false, message: 'Cannot reject approved adjustment' });
    }

    // Use transaction to reverse inventory changes
    await sequelize.transaction(async (t) => {
      // Reverse inventory changes
      const inventory = await adjustment.product.getInventory({ transaction: t });
      if (inventory) {
        if (adjustment.adjustmentType === 'addition') {
          await inventory.decrement('quantity', { by: adjustment.quantity, transaction: t });
        } else {
          await inventory.increment('quantity', { by: adjustment.quantity, transaction: t });
        }
        await inventory.update({ updatedById: req.user.id }, { transaction: t });
      }

      // Reverse batch changes if applicable
      if (adjustment.batchId) {
        const batch = await Batch.findByPk(adjustment.batchId, { transaction: t });
        if (batch) {
          if (adjustment.adjustmentType === 'addition') {
            await batch.decrement('quantityAvailable', { by: adjustment.quantity, transaction: t });
          } else {
            await batch.increment('quantityAvailable', { by: adjustment.quantity, transaction: t });
          }
        }
      }

      // Delete the adjustment record
      await adjustment.destroy({ transaction: t });
    });

    res.json({
      success: true,
      message: 'Stock adjustment rejected and reversed successfully'
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   DELETE api/stock-adjustments/:id
// @desc    Delete a stock adjustment (only if not approved)
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const adjustment = await StockAdjustment.findByPk(req.params.id);
    if (!adjustment) {
      return res.status(404).json({ success: false, message: 'Stock adjustment not found' });
    }

    if (adjustment.isApproved) {
      return res.status(400).json({ success: false, message: 'Cannot delete approved adjustment' });
    }

    await adjustment.destroy();

    res.json({
      success: true,
      message: 'Stock adjustment deleted successfully'
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;