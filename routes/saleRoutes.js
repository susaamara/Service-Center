const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op, Transaction } = require('sequelize');

/** PostgreSQL deadlock (40P01): retry a few times with backoff */
async function runWithDeadlockRetry(fn, maxAttempts = 4) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const code = err?.parent?.code || err?.original?.code;
      const isDeadlock =
        code === '40P01' ||
        (typeof err?.message === 'string' && /deadlock/i.test(err.message));
      if (isDeadlock && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 40 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
const auth = require('../middleware/auth');
const { Sale, SaleItem, Product, User, Inventory, ensureSaleUserAssociation } = require('../models');
const { sequelize } = require('../config/database');
const { isDeferredPaymentMethod } = require('../utils/paymentDeferred');

ensureSaleUserAssociation();

// @route   GET api/sales
// @desc    Get all sales with optional filters
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { user, status, startDate, endDate, minAmount, maxAmount, transactionId, limit } = req.query;
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);

    // Build where clause for filtering
    const whereClause = {};

    if (transactionId) {
      whereClause.transactionId = { [Op.like]: `%${transactionId}%` };
    }

    if (user) {
      whereClause.userId = parseInt(user);
    }

    if (status) {
      whereClause.status = status;
    }

    if (startDate || endDate) {
      whereClause.createdAt = {};
      if (startDate) {
        whereClause.createdAt[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        whereClause.createdAt[Op.lte] = new Date(endDate);
      }
    }

    if (minAmount !== undefined) {
      whereClause.netAmount = { ...whereClause.netAmount, [Op.gte]: parseFloat(minAmount) };
    }

    if (maxAmount !== undefined) {
      whereClause.netAmount = { ...whereClause.netAmount, [Op.lte]: parseFloat(maxAmount) };
    }

    const sales = await Sale.findAll({
      where: whereClause,
      limit: limitNum,
      include: [
        {
          model: SaleItem,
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

    const userIds = [...new Set(sales.map((s) => s.userId).filter(Boolean))];
    const users = userIds.length
      ? await User.findAll({
          where: { id: userIds },
          attributes: ['id', 'firstName', 'lastName', 'username']
        })
      : [];
    const userById = Object.fromEntries(users.map((u) => [u.id, u.get({ plain: true })]));
    const data = sales.map((s) => {
      const plain = s.get({ plain: true });
      plain.user = userById[s.userId] || null;
      return plain;
    });

    res.json({
      success: true,
      count: data.length,
      data
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/sales/complete
// @desc    Mark one or more pending (cheque/credit) sales as completed
// @access  Private
router.post('/complete', auth, [
  body('saleIds').isArray({ min: 1 }).withMessage('saleIds array is required'),
  body('saleIds.*').isInt({ min: 1 }).withMessage('Each sale ID must be a positive integer'),
  body('chequeNumber').optional().isString().withMessage('Cheque number must be a string'),
  body('completedAt').optional().isString().withMessage('Completed date must be a string'),
  body('comment').optional().isString().withMessage('Comment must be a string')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }
    const { saleIds, chequeNumber, completedAt, comment } = req.body;
    const completedDate = completedAt ? new Date(completedAt) : new Date();
    const updates = {
      status: 'completed',
      completedAt: completedDate,
      chequeNumber: chequeNumber != null && String(chequeNumber).trim() !== '' ? String(chequeNumber).trim() : null,
      completionComment: comment != null && String(comment).trim() !== '' ? String(comment).trim() : null
    };
    const results = { updated: [], notFound: [], notPending: [] };
    for (const id of saleIds) {
      const sale = await Sale.findByPk(id);
      if (!sale) {
        results.notFound.push(id);
        continue;
      }
      if (sale.status !== 'pending') {
        results.notPending.push(id);
        continue;
      }
      await sale.update(updates);
      results.updated.push(id);
    }
    return res.json({
      success: true,
      message: `${results.updated.length} sale(s) marked complete`,
      data: results
    });
  } catch (error) {
    console.error('Complete sales error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/sales/customer-names
// @desc    Get distinct customer names for suggestions (optional ?q= for search)
// @access  Private
router.get('/customer-names', auth, async (req, res) => {
  try {
    const { q } = req.query;
    const all = await Sale.findAll({
      attributes: ['customerName'],
      where: { customerName: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
      raw: true
    });
    let names = [...new Set(all.map(r => r.customerName).filter(Boolean))].sort();
    if (q && String(q).trim()) {
      const lower = String(q).trim().toLowerCase();
      names = names.filter(n => n && n.toLowerCase().includes(lower));
    }
    res.json({ success: true, data: names });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/sales/:id
// @desc    Get sale by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const sale = await Sale.findByPk(req.params.id, {
      include: [
        {
          model: SaleItem,
          as: 'items',
          include: [{
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'barcode']
          }]
        }
      ]
    });

    if (!sale) {
      return res.status(404).json({ success: false, message: 'Sale not found' });
    }

    const cashierRow = await User.findByPk(sale.userId, {
      attributes: ['id', 'firstName', 'lastName', 'username']
    });
    const dataPayload = sale.get({ plain: true });
    dataPayload.user = cashierRow ? cashierRow.get({ plain: true }) : null;

    res.json({
      success: true,
      data: dataPayload
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/sales
// @desc    Create a new sale
// @access  Private (Cashier and above)
router.post('/', auth, [
  body('userId').isInt({ min: 1 }).withMessage('User ID must be a positive integer'),
  body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
  body('items.*.productId').isInt({ min: 1 }).withMessage('Product ID must be a positive integer'),
  body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  body('items.*.unitPrice').isFloat({ min: 0 }).withMessage('Unit price must be a positive number'),
  body('paymentMethod').isString().withMessage('Payment method is required'),
  body('status').optional().isIn(['pending', 'completed', 'void']).withMessage('Status must be pending, completed, or void')
], async (req, res) => {
  try {
    ensureSaleUserAssociation();

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.error('Sale Validation Errors:', errors.array());
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const {
      userId,
      items,
      paymentMethod,
      status: statusBody,
      discountAmount = 0,
      tenderedAmount,
      change,
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      customerNotes
    } = req.body;
    // Pending vs completed follows payment method only (credit/cheque/…); ignore client status except void
    let status;
    const sb = statusBody !== undefined && statusBody !== null ? String(statusBody).trim().toLowerCase() : '';
    if (sb === 'void') {
      status = 'void';
    } else {
      status = isDeferredPaymentMethod(paymentMethod) ? 'pending' : 'completed';
    }

    // Cashier for the sale: always the logged-in user (auth middleware sets req.user).
    const saleUserId = Number(req.user.id);
    const user = await User.findByPk(saleUserId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Calculate totals
    let totalAmount = 0;

    // Validate all products exist and calculate total
    for (const item of items) {
      const product = await Product.findByPk(item.productId);
      if (!product) {
        return res.status(404).json({ success: false, message: `Product with ID ${item.productId} not found` });
      }

      const itemTotal = item.quantity * item.unitPrice;
      totalAmount += itemTotal;
    }

    // Check if tax is provided in the request, otherwise default to 0
    const taxAmount = req.body.taxAmount !== undefined ? req.body.taxAmount : 0;
    const netAmount = totalAmount - discountAmount + taxAmount;

    // Create transaction ID
    const transactionId = `TXN-${Date.now()}`;
    const typeRaw = req.body.type || 'sale';
    const typeNorm = String(typeRaw).trim().toLowerCase();
    const type =
      typeNorm === 'return' ? 'return' :
      (typeNorm === 'quotation' || typeNorm === 'quotations') ? 'quotation' :
      'sale';
    const originalSaleId = req.body.originalSaleId || null;
    const notes = req.body.notes || null;

    // Process line items in productId order so concurrent sales lock inventory rows in the same order (avoids deadlocks)
    const sortedItems = [...items].sort(
      (a, b) => parseInt(a.productId, 10) - parseInt(b.productId, 10)
    );

    // Use transaction to ensure data consistency; retry on transient deadlock
    const result = await runWithDeadlockRetry(() =>
      sequelize.transaction(async (t) => {
      // Create the sale
      const newSale = await Sale.create({
        transactionId,
        userId: saleUserId,
        totalAmount,
        discountAmount,
        taxAmount,
        netAmount,
        paymentMethod,
        status,
        type,
        originalSaleId,
        notes,
        customerName: customerName && String(customerName).trim() ? String(customerName).trim() : null,
        customerPhone: customerPhone && String(customerPhone).trim() ? String(customerPhone).trim() : null,
        customerEmail: customerEmail && String(customerEmail).trim() ? String(customerEmail).trim() : null,
        customerAddress: customerAddress && String(customerAddress).trim() ? String(customerAddress).trim() : null,
        customerNotes: customerNotes && String(customerNotes).trim() ? String(customerNotes).trim() : null,
        tenderedAmount: tenderedAmount || null,
        change: change || null
      }, { transaction: t });

      // Create sale items and adjust inventory (ensure numeric quantities for correct stock math)
      for (const item of sortedItems) {
        const productId = parseInt(item.productId, 10);
        const qty = Math.max(0, parseInt(item.quantity, 10) || 0);
        if (!productId || isNaN(productId) || qty <= 0) {
          throw new Error(`Invalid item: productId=${item.productId}, quantity=${item.quantity}`);
        }

        await SaleItem.create({
          saleId: newSale.id,
          productId,
          quantity: qty,
          unitPrice: item.unitPrice,
          totalPrice: qty * item.unitPrice,
          discountAmount: item.discountAmount || 0
        }, { transaction: t });

        // Quotations do not touch inventory
        if (type === 'quotation') continue;

        // Adjust inventory: on sale decrement, on return increment (add stock back by return qty)
        let inventory = await Inventory.findOne({
          where: { productId },
          order: [['id', 'ASC']],
          transaction: t,
          lock: Transaction.LOCK.UPDATE
        });
        const currentQty = Number(inventory?.quantity) || 0;
        if (inventory) {
          let newQuantity;
          if (type === 'return') {
            newQuantity = currentQty + qty;
          } else {
            // Allow sale even when stock is 0 or insufficient (inventory may go negative)
            newQuantity = currentQty - qty;
          }
          await inventory.update({
            quantity: newQuantity,
            updatedById: req.user.id
          }, { transaction: t });
        } else if (type === 'return') {
          await Inventory.create({
            productId,
            quantity: qty,
            updatedById: req.user.id
          }, { transaction: t });
        } else {
          // Sale with no inventory record: create and set quantity to -qty (allow sale when stock is 0)
          inventory = await Inventory.create({
            productId,
            quantity: 0,
            updatedById: req.user.id
          }, { transaction: t });
          const newQuantity = 0 - qty;
          await inventory.update({
            quantity: newQuantity,
            updatedById: req.user.id
          }, { transaction: t });
        }
      }

      return newSale;
    })
    );

    // Build response without nested Sale→include (avoids Sequelize "User is not associated to Sale" / eager-load bugs)
    const saleRow = await Sale.findByPk(result.id);
    const lineRows = await SaleItem.findAll({
      where: { saleId: result.id },
      include: [{
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'barcode']
      }],
      order: [['id', 'ASC']]
    });
    const cashierRow = await User.findByPk(result.userId, {
      attributes: ['id', 'firstName', 'lastName', 'username']
    });
    const dataPayload = saleRow ? saleRow.get({ plain: true }) : null;
    if (dataPayload) {
      dataPayload.items = lineRows.map((row) => row.get({ plain: true }));
      dataPayload.user = cashierRow ? cashierRow.get({ plain: true }) : null;
    }

    res.status(201).json({
      success: true,
      message: 'Sale created successfully',
      data: dataPayload
    });
  } catch (error) {
    console.error('Error creating sale:', error);
    // Return specific error message for debugging
    res.status(500).json({
      success: false,
      message: error.message || 'Server Error',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// @route   PUT api/sales/:id
// @desc    Update a sale
// @access  Private (Manager/Admin only)
router.put('/:id', auth, [
  body('status').optional().isIn(['pending', 'completed', 'void']).withMessage('Status must be pending, completed, or void'),
  body('paymentMethod').optional().isIn(['cash', 'card', 'digital', 'cheque', 'credit']).withMessage('Payment method must be cash, card, digital, cheque, or credit')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const sale = await Sale.findByPk(req.params.id, {
      include: [{ model: SaleItem, as: 'items' }]
    });

    if (!sale) {
      return res.status(404).json({ success: false, message: 'Sale not found' });
    }

    const { status, paymentMethod, items, chequeNumber, completedAt, completionComment } = req.body;

    await sequelize.transaction(async (t) => {
      // If status is changing to 'void', restore all inventory
      if (status === 'void' && sale.status !== 'void') {
        for (const item of sale.items) {
          const inventory = await Inventory.findOne({ where: { productId: item.productId } }, { transaction: t });
          if (inventory) {
            await inventory.update({
              quantity: inventory.quantity + item.quantity,
              updatedById: req.user.id
            }, { transaction: t });
          }
        }
      }
      // If editing items (and not just voiding)
      else if (items && Array.isArray(items)) {
        // This is a more complex edit logic:
        // 1. Revert old inventory changes
        // 2. Remove old SaleItems
        // 3. Create new SaleItems
        // 4. Apply new inventory changes

        for (const oldItem of sale.items) {
          const inventory = await Inventory.findOne({ where: { productId: oldItem.productId } }, { transaction: t });
          if (inventory) {
            await inventory.update({
              quantity: inventory.quantity + oldItem.quantity,
              updatedById: req.user.id
            }, { transaction: t });
          }
        }

        await SaleItem.destroy({ where: { saleId: sale.id }, transaction: t });

        let newTotalAmount = 0;
        for (const newItem of items) {
          const itemTotal = newItem.quantity * newItem.unitPrice;
          newTotalAmount += itemTotal;

          await SaleItem.create({
            saleId: sale.id,
            productId: newItem.productId,
            quantity: newItem.quantity,
            unitPrice: newItem.unitPrice,
            totalPrice: itemTotal,
            discountAmount: newItem.discountAmount || 0
          }, { transaction: t });

          const inventory = await Inventory.findOne({ where: { productId: newItem.productId } }, { transaction: t });
          if (inventory) {
            await inventory.update({
              quantity: inventory.quantity - newItem.quantity,
              updatedById: req.user.id
            }, { transaction: t });
          }
        }

        // Recalculate main sale totals
        const discountAmount = req.body.discountAmount !== undefined ? req.body.discountAmount : sale.discountAmount;
        const taxAmount = req.body.taxAmount !== undefined ? req.body.taxAmount : sale.taxAmount;
        const netAmount = newTotalAmount - discountAmount + taxAmount;

        await sale.update({
          totalAmount: newTotalAmount,
          discountAmount,
          taxAmount,
          netAmount,
          status: status || sale.status,
          paymentMethod: paymentMethod || sale.paymentMethod
        }, { transaction: t });
      } else {
        // Just update basic fields (including completion fields when marking completed)
        const updateFields = {};
        if (status !== undefined) updateFields.status = status;
        if (paymentMethod !== undefined) updateFields.paymentMethod = paymentMethod;
        if (status === 'completed' && sale.status === 'pending') {
          updateFields.completedAt = completedAt ? new Date(completedAt) : new Date();
          if (chequeNumber !== undefined) updateFields.chequeNumber = String(chequeNumber).trim() || null;
          if (completionComment !== undefined) updateFields.completionComment = String(completionComment).trim() || null;
        }
        await sale.update(updateFields, { transaction: t });
      }
    });

    res.json({
      success: true,
      message: 'Sale updated successfully',
      data: await Sale.findByPk(sale.id, { include: [{ model: SaleItem, as: 'items' }] })
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/sales/:id/convert-to-sale
// @desc    Convert a quotation to a normal sale (adjust inventory, set type=sale)
// @access  Private
router.post('/:id/convert-to-sale', auth, async (req, res) => {
  try {
    const saleId = parseInt(req.params.id, 10);
    if (!saleId) return res.status(400).json({ success: false, message: 'Invalid sale id' });

    const sale = await Sale.findByPk(saleId, { include: [{ model: SaleItem, as: 'items' }] });
    if (!sale) return res.status(404).json({ success: false, message: 'Sale not found' });

    const currentType = String(sale.type || '').trim().toLowerCase();
    if (currentType !== 'quotation') {
      return res.status(400).json({ success: false, message: 'Only quotations can be converted' });
    }
    if (String(sale.status || '').trim().toLowerCase() === 'void') {
      return res.status(400).json({ success: false, message: 'Void quotation cannot be converted' });
    }

    const items = Array.isArray(sale.items) ? sale.items : [];
    if (items.length === 0) {
      return res.status(400).json({ success: false, message: 'Quotation has no items' });
    }

    await runWithDeadlockRetry(() =>
      sequelize.transaction(async (t) => {
        const sorted = [...items].sort((a, b) => parseInt(a.productId, 10) - parseInt(b.productId, 10));
        for (const it of sorted) {
          const productId = parseInt(it.productId, 10);
          const qty = Math.max(0, parseInt(it.quantity, 10) || 0);
          if (!productId || qty <= 0) continue;

          let inventory = await Inventory.findOne({
            where: { productId },
            order: [['id', 'ASC']],
            transaction: t,
            lock: Transaction.LOCK.UPDATE
          });
          const currentQty = Number(inventory?.quantity) || 0;
          if (inventory) {
            await inventory.update({
              quantity: currentQty - qty,
              updatedById: req.user.id
            }, { transaction: t });
          } else {
            inventory = await Inventory.create({
              productId,
              quantity: 0,
              updatedById: req.user.id
            }, { transaction: t });
            await inventory.update({
              quantity: 0 - qty,
              updatedById: req.user.id
            }, { transaction: t });
          }
        }

        const nextStatus = isDeferredPaymentMethod(sale.paymentMethod) ? 'pending' : 'completed';
        const nextNotes = sale.notes
          ? `${sale.notes} | converted_from_quotation`
          : 'converted_from_quotation';
        await sale.update({ type: 'sale', status: nextStatus, notes: nextNotes }, { transaction: t });
      })
    );

    const updated = await Sale.findByPk(saleId, {
      include: [{
        model: SaleItem,
        as: 'items',
        include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'barcode'] }],
      }],
    });

    return res.json({
      success: true,
      message: 'Quotation converted to sale',
      data: updated ? updated.get({ plain: true }) : null
    });
  } catch (error) {
    console.error('Convert quotation error:', error);
    return res.status(500).json({ success: false, message: error.message || 'Server Error' });
  }
});

// @route   DELETE api/sales/:id
// @desc    Void a sale (soft delete)
// @access  Private (Manager/Admin only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const sale = await Sale.findByPk(req.params.id, {
      include: [{ model: SaleItem, as: 'items' }]
    });

    if (!sale) {
      return res.status(404).json({ success: false, message: 'Sale not found' });
    }

    if (sale.status === 'void') {
      return res.status(400).json({ success: false, message: 'Sale is already voided' });
    }

    await sequelize.transaction(async (t) => {
      // Restore inventory
      for (const item of sale.items) {
        const inventory = await Inventory.findOne({ where: { productId: item.productId } }, { transaction: t });
        if (inventory) {
          await inventory.update({
            quantity: inventory.quantity + item.quantity,
            updatedById: req.user.id
          }, { transaction: t });
        }
      }

      await sale.update({ status: 'void' }, { transaction: t });
    });

    res.json({
      success: true,
      message: 'Sale voided successfully',
      data: sale
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;