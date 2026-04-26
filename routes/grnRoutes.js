const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const auth = require('../middleware/auth');
const { GRN, GRNItem, Supplier, Product, User, Batch, Inventory, Warehouse, WarehouseStock } = require('../models');
const { sequelize } = require('../config/database');

// @route   GET api/grns/last
// @desc    Get the most recent GRN
// @access  Private
router.get('/last', auth, async (req, res) => {
  try {
    const lastGRN = await GRN.findOne({
      include: [
        {
          model: GRNItem,
          as: 'items',
          include: [{
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'barcode']
          }]
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    if (!lastGRN) {
      return res.status(404).json({ success: false, message: 'No GRNs found' });
    }

    res.json({
      success: true,
      data: lastGRN
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/grns
// @desc    Get all GRNs with optional filters
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { supplier, status, startDate, endDate, grnNumber } = req.query;

    // Build where clause for filtering
    const whereClause = {};

    if (grnNumber) {
      whereClause.grnNumber = { [Op.like]: `%${grnNumber}%` };
    }

    if (supplier) {
      whereClause.supplierId = parseInt(supplier);
    }

    if (status) {
      whereClause.status = status;
    }

    if (startDate || endDate) {
      whereClause.receivedDate = {};
      if (startDate) {
        whereClause.receivedDate[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        whereClause.receivedDate[Op.lte] = new Date(endDate);
      }
    }

    const grns = await GRN.findAll({
      where: whereClause,
      include: [
        {
          model: Supplier,
          as: 'supplier',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'receivedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: GRNItem,
          as: 'items',
          include: [{
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'barcode']
          }]
        }
      ],
      order: [['receivedDate', 'DESC'], ['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      count: grns.length,
      data: grns
    });
  } catch (error) {
    console.error('GRN Fetch Error:', error);
    console.error('Stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Server Error',
      error: error.message
    });
  }
});

// @route   GET api/grns/:id
// @desc    Get GRN by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const grn = await GRN.findByPk(req.params.id, {
      include: [
        {
          model: Supplier,
          as: 'supplier',
          attributes: ['id', 'name', 'contactPerson', 'email', 'phone']
        },
        {
          model: User,
          as: 'receivedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: GRNItem,
          as: 'items',
          include: [{
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'barcode', 'sellingPrice']
          }]
        }
      ]
    });

    if (!grn) {
      return res.status(404).json({ success: false, message: 'GRN not found' });
    }

    res.json({
      success: true,
      data: grn
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/grns
// @desc    Create a new GRN
// @access  Private
router.post('/', auth, [
  body('supplierId').isInt({ min: 1 }).withMessage('Supplier ID must be a positive integer'),
  body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
  body('items.*.productId').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('items.*.quantityReceived').isInt({ min: 1 }).withMessage('Quantity received must be at least 1'),
  body('items.*.unitCost').isFloat({ min: 0 }).withMessage('Unit cost must be a positive number'),
  body('items.*.sellingPrice').optional().isFloat({ min: 0 }).withMessage('Selling price must be a positive number')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { supplierId, purchaseOrderId, items, notes, invoiceNumber, deliveryNote, warehouseId } = req.body;

    // Validate supplier exists
    const supplier = await Supplier.findByPk(supplierId);
    if (!supplier) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    // Validate warehouse exists if provided
    if (warehouseId) {
      const warehouse = await Warehouse.findByPk(warehouseId);
      if (!warehouse) {
        return res.status(404).json({ success: false, message: 'Warehouse not found' });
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

    // Generate GRN number
    const grnNumber = `GRN-${Date.now()}`;

    // Calculate totals
    let totalItems = items.length;
    let totalQuantity = 0;
    let totalCost = 0;

    for (const item of items) {
      totalQuantity += item.quantityReceived;
      totalCost += item.quantityReceived * item.unitCost;
    }

    // Use transaction to ensure data consistency
    const result = await sequelize.transaction(async (t) => {
      // Create the GRN
      const newGRN = await GRN.create({
        grnNumber,
        supplierId,
        warehouseId: warehouseId || null,
        purchaseOrderId: purchaseOrderId || null,
        totalItems,
        totalQuantity,
        totalCost,
        receivedById: req.user.id,
        notes: notes || null,
        invoiceNumber: invoiceNumber || null,
        deliveryNote: deliveryNote || null,
        status: 'received'
      }, { transaction: t });

      // Create GRN items and update inventory/batches
      for (const item of items) {
        const product = products.find(p => p.id === item.productId);

        // Create GRN item
        await GRNItem.create({
          grnId: newGRN.id,
          productId: item.productId,
          batchNumber: item.batchNumber || null,
          quantityOrdered: item.quantityOrdered || item.quantityReceived,
          quantityReceived: item.quantityReceived,
          unitCost: item.unitCost,
          totalCost: item.quantityReceived * item.unitCost,
          sellingPrice: item.sellingPrice || null,
          expiryDate: item.expiryDate || null,
          manufacturingDate: item.manufacturingDate || null,
          location: item.location || null,
          remarks: item.remarks || null
        }, { transaction: t });

        // Create/update batch if batch number provided
        let batchInstance = null;
        if (item.batchNumber) {
          const [batch] = await Batch.findOrCreate({
            where: { batchNumber: item.batchNumber },
            defaults: {
              batchNumber: item.batchNumber,
              productId: item.productId,
              supplierId: supplierId,
              manufacturingDate: item.manufacturingDate || null,
              expiryDate: item.expiryDate || null,
              quantityReceived: item.quantityReceived,
              quantityAvailable: item.quantityReceived,
              costPrice: item.unitCost,
              sellingPrice: item.sellingPrice || null,
              lastSellingPrice: product.sellingPrice || null,
              location: item.location || null
            },
            transaction: t
          });
          
          batchInstance = batch;

          if (!batch.isNewRecord) {
            // Update existing batch
            await batch.increment({
              quantityReceived: item.quantityReceived,
              quantityAvailable: item.quantityReceived
            }, { transaction: t });

            // Update selling price if provided
            if (item.sellingPrice) {
              await batch.update({
                sellingPrice: item.sellingPrice,
                lastSellingPrice: batch.lastSellingPrice || product.sellingPrice || null
              }, { transaction: t });
            }
          } else {
            // For new batches, set lastSellingPrice from current product price
            await batch.update({
              lastSellingPrice: product.sellingPrice || null
            }, { transaction: t });
          }
        }

        // Update Warehouse Stock
        if (warehouseId) {
          const warehouseStock = await WarehouseStock.findOne({
            where: { 
              warehouseId, 
              productId: item.productId,
              batchId: batchInstance ? batchInstance.id : null
            },
            transaction: t
          });

          if (warehouseStock) {
            await warehouseStock.increment('quantity', { by: item.quantityReceived, transaction: t });
          } else {
            await WarehouseStock.create({
              warehouseId,
              productId: item.productId,
              quantity: item.quantityReceived,
              batchId: batchInstance ? batchInstance.id : null
            }, { transaction: t });
          }
        }

        // Update main inventory
        const inventory = await Inventory.findOne({
          where: { productId: item.productId },
          transaction: t
        });

        if (inventory) {
          await inventory.increment('quantity', { by: item.quantityReceived, transaction: t });
          await inventory.update({ updatedById: req.user.id }, { transaction: t });
        } else {
          // Create inventory record if it doesn't exist
          await Inventory.create({
            productId: item.productId,
            quantity: item.quantityReceived,
            updatedById: req.user.id
          }, { transaction: t });
        }
      }

      return newGRN;
    });

    // Fetch the complete GRN with items
    const completeGRN = await GRN.findByPk(result.id, {
      include: [
        {
          model: Supplier,
          as: 'supplier',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'receivedBy',
          attributes: ['id', 'firstName', 'lastName', 'username']
        },
        {
          model: GRNItem,
          as: 'items',
          include: [{
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'barcode']
          }]
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Goods received note created successfully',
      data: completeGRN
    });
  } catch (error) {
    console.error('Error creating GRN:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Server Error',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// @route   PUT api/grns/:id
// @desc    Update a GRN
// @access  Private
router.put('/:id', auth, async (req, res) => {
  try {
    const grn = await GRN.findByPk(req.params.id, {
      include: [{ model: GRNItem, as: 'items' }]
    });
    if (!grn) {
      return res.status(404).json({ success: false, message: 'GRN not found' });
    }

    if (grn.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cannot update cancelled GRN' });
    }

    const {
      supplierId, purchaseOrderId, items, notes, invoiceNumber,
      deliveryNote, invoiceDate, expectedDeliveryDate, status,
      taxAmount, discountAmount, warehouseId
    } = req.body;

    await sequelize.transaction(async (t) => {
      // 1. If the GRN was already 'received', revert previous inventory/batch changes
      if (grn.status === 'received') {
        for (const item of grn.items) {
          const inventory = await Inventory.findOne({
            where: { productId: item.productId },
            transaction: t
          });
          if (inventory) {
            await inventory.decrement('quantity', { by: item.quantityReceived, transaction: t });
          }

          let batchId = null;
          if (item.batchNumber) {
            const batch = await Batch.findOne({
              where: { batchNumber: item.batchNumber, productId: item.productId },
              transaction: t
            });
            if (batch) {
              batchId = batch.id;
              await batch.decrement({
                quantityReceived: item.quantityReceived,
                quantityAvailable: item.quantityReceived
              }, { transaction: t });
            }
          }
          
          // Revert WarehouseStock
          if (grn.warehouseId) {
             const warehouseStock = await WarehouseStock.findOne({
                where: { 
                    warehouseId: grn.warehouseId, 
                    productId: item.productId,
                    batchId: batchId
                },
                transaction: t
             });
             if (warehouseStock) {
                 await warehouseStock.decrement('quantity', { by: item.quantityReceived, transaction: t });
             }
          }
        }
      }

      // 2. Remove old items
      await GRNItem.destroy({ where: { grnId: grn.id }, transaction: t });

      // 3. Update GRN header
      const totalQuantity = items ? items.reduce((sum, item) => sum + Number(item.quantityReceived), 0) : grn.totalQuantity;
      const totalCost = items ? items.reduce((sum, item) => sum + (Number(item.quantityReceived) * Number(item.unitCost)), 0) : grn.totalCost;

      await grn.update({
        supplierId: supplierId || grn.supplierId,
        purchaseOrderId: purchaseOrderId || grn.purchaseOrderId,
        totalItems: items ? items.length : grn.totalItems,
        totalQuantity,
        totalCost,
        notes: notes !== undefined ? notes : grn.notes,
        invoiceNumber: invoiceNumber !== undefined ? invoiceNumber : grn.invoiceNumber,
        deliveryNote: deliveryNote !== undefined ? deliveryNote : grn.deliveryNote,
        invoiceDate: invoiceDate !== undefined ? invoiceDate : grn.invoiceDate,
        expectedDeliveryDate: expectedDeliveryDate !== undefined ? expectedDeliveryDate : grn.expectedDeliveryDate,
        taxAmount: taxAmount !== undefined ? Number(taxAmount) : grn.taxAmount,
        discountAmount: discountAmount !== undefined ? Number(discountAmount) : grn.discountAmount,
        status: status || grn.status
      }, { transaction: t });

      // 4. Create new items and apply inventory/batch changes (if status is 'received')
      if (items && Array.isArray(items)) {
        for (const item of items) {
          await GRNItem.create({
            grnId: grn.id,
            productId: item.productId,
            batchNumber: item.batchNumber || null,
            quantityOrdered: item.quantityOrdered || item.quantityReceived,
            quantityReceived: item.quantityReceived,
            unitCost: item.unitCost,
            totalCost: item.quantityReceived * item.unitCost,
            expiryDate: item.expiryDate || null,
            manufacturingDate: item.manufacturingDate || null,
            location: item.location || null,
            remarks: item.remarks || null
          }, { transaction: t });

          if ((status || grn.status) === 'received') {
            // Apply inventory
            const inventory = await Inventory.findOne({
              where: { productId: item.productId },
              transaction: t
            });
            if (inventory) {
              await inventory.increment('quantity', { by: item.quantityReceived, transaction: t });
            } else {
              await Inventory.create({
                productId: item.productId,
                quantity: item.quantityReceived,
                updatedById: req.user.id
              }, { transaction: t });
            }

            // Apply batch
            let batchInstance = null;
            if (item.batchNumber) {
              const [batch] = await Batch.findOrCreate({
                where: { batchNumber: item.batchNumber, productId: item.productId },
                defaults: {
                  batchNumber: item.batchNumber,
                  productId: item.productId,
                  supplierId: supplierId || grn.supplierId,
                  manufacturingDate: item.manufacturingDate || null,
                  expiryDate: item.expiryDate || null,
                  quantityReceived: item.quantityReceived,
                  quantityAvailable: item.quantityReceived,
                  costPrice: item.unitCost
                },
                transaction: t
              });
              batchInstance = batch;

              if (!batch.isNewRecord) {
                await batch.increment({
                  quantityReceived: item.quantityReceived,
                  quantityAvailable: item.quantityReceived
                }, { transaction: t });
              }
            }

            // Apply WarehouseStock
            const targetWarehouseId = warehouseId || grn.warehouseId;
            if (targetWarehouseId) {
                const warehouseStock = await WarehouseStock.findOne({
                  where: { 
                    warehouseId: targetWarehouseId, 
                    productId: item.productId,
                    batchId: batchInstance ? batchInstance.id : null
                  },
                  transaction: t
                });
      
                if (warehouseStock) {
                  await warehouseStock.increment('quantity', { by: item.quantityReceived, transaction: t });
                } else {
                  await WarehouseStock.create({
                    warehouseId: targetWarehouseId,
                    productId: item.productId,
                    quantity: item.quantityReceived,
                    batchId: batchInstance ? batchInstance.id : null
                  }, { transaction: t });
                }
            }
          }
        }
      }
    });

    res.json({
      success: true,
      message: 'GRN updated successfully',
      data: await GRN.findByPk(grn.id, {
        include: [
          { model: Supplier, as: 'supplier' },
          { model: User, as: 'receivedBy' },
          { model: GRNItem, as: 'items' }
        ]
      })
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   DELETE api/grns/:id
// @desc    Cancel a GRN (reverse inventory changes)
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const grn = await GRN.findByPk(req.params.id, {
      include: [{ model: GRNItem, as: 'items' }]
    });

    if (!grn) {
      return res.status(404).json({ success: false, message: 'GRN not found' });
    }

    if (grn.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'GRN is already cancelled' });
    }

    // Use transaction to reverse inventory changes
    await sequelize.transaction(async (t) => {
      // Reverse inventory and batch changes
      for (const item of grn.items) {
        const inventory = await Inventory.findOne({
          where: { productId: item.productId },
          transaction: t
        });

        if (inventory) {
          await inventory.decrement('quantity', { by: item.quantityReceived, transaction: t });
          await inventory.update({ updatedById: req.user.id }, { transaction: t });
        }

        // Reverse batch changes if applicable
        if (item.batchNumber) {
          const batch = await Batch.findOne({
            where: { batchNumber: item.batchNumber }
          }, { transaction: t });

          if (batch) {
            await batch.decrement({
              quantityReceived: item.quantityReceived,
              quantityAvailable: item.quantityReceived
            }, { transaction: t });
          }
        }
      }

      // Mark GRN as cancelled
      await grn.update({ status: 'cancelled' }, { transaction: t });
    });

    res.json({
      success: true,
      message: 'GRN cancelled successfully',
      data: grn
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;