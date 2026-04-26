const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const { DummyTransaction, User } = require('../models');
const auth = require('../middleware/auth');
const { isDeferredPaymentMethod } = require('../utils/paymentDeferred');

// Get all dummy transactions (optional ?limit= for list performance)
router.get('/', async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
        const transactions = await DummyTransaction.findAll({
            order: [['id', 'DESC']],
            limit,
            include: [{ model: User, as: 'user', attributes: ['id', 'firstName', 'lastName', 'username'], required: false }]
        });
        res.json({
            success: true,
            data: transactions
        });
    } catch (error) {
        console.error('Error fetching dummy transactions:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
});

// Get all dummy product items from dummy transactions (for Dummy Products screen) – every added item, editable; optional date filter
router.get('/items/dummy-products', async (req, res) => {
    try {
        const { fromDate, toDate } = req.query;
        const where = {};
        if (fromDate || toDate) {
            where.createdAt = {};
            if (fromDate) {
                const from = new Date(fromDate);
                from.setHours(0, 0, 0, 0);
                where.createdAt[Op.gte] = from;
            }
            if (toDate) {
                const to = new Date(toDate);
                to.setHours(23, 59, 59, 999);
                where.createdAt[Op.lte] = to;
            }
        }
        const transactions = await DummyTransaction.findAll({
            where: Object.keys(where).length ? where : undefined,
            order: [['id', 'DESC']],
            attributes: ['id', 'payload', 'createdAt']
        });
        const list = [];
        let rowId = 0;
        for (const t of transactions) {
            const items = t.payload?.items || [];
            for (const item of items) {
                const isManual = item.isManualEntry ||
                    (typeof (item.productId || item.id) === 'string' && String(item.productId || item.id).startsWith('DUM-'));
                const isRealProduct = typeof (item.productId || item.id) === 'number' || (typeof (item.productId || item.id) === 'string' && /^\d+$/.test(String(item.productId || item.id)));
                if (isRealProduct && !isManual) continue;
                const rawBarcode = item.barcode != null ? String(item.barcode).trim() : '';
                const barcode = rawBarcode && !rawBarcode.startsWith('DUM-') ? rawBarcode : '';
                const name = (item.name || '').trim() || 'Unnamed';
                const price = parseFloat(item.price || item.unitPrice || 0) || 0;
                const qty = parseInt(item.quantity, 10);
                const quantity = !isNaN(qty) && qty >= 0 ? qty : 1;
                const discountAmount = parseFloat(item.discountAmount || item.discount || 0) || 0;
                const costPrice = item.costPrice != null ? parseFloat(item.costPrice) : null;
                const minStockLevel = item.minStockLevel != null ? parseInt(item.minStockLevel, 10) : 0;
                const wage = item.wage != null ? parseFloat(item.wage) : null;
                rowId += 1;
                list.push({
                    id: `dummy_${t.id}_${rowId}`,
                    barcode: barcode || '',
                    name,
                    sellingPrice: price,
                    quantity: Number.isFinite(quantity) ? quantity : 1,
                    discount: discountAmount,
                    costPrice: costPrice != null && !isNaN(costPrice) ? costPrice : '',
                    minStockLevel: Number.isFinite(minStockLevel) && minStockLevel >= 0 ? minStockLevel : '',
                    wage: wage != null && !isNaN(wage) ? wage : '',
                    createdAt: t.createdAt,
                    _source: 'dummy'
                });
            }
        }
        res.json({ success: true, data: list });
    } catch (error) {
        console.error('Error fetching dummy products:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
});

// @route   POST api/dummy-transactions/complete
// @desc    Mark one or more pending (cheque/credit/debit) dummy transactions as completed
// @access  Private
router.post('/complete', auth, [
  body('dummyIds').isArray({ min: 1 }).withMessage('dummyIds array is required'),
  body('dummyIds.*').isInt({ min: 1 }).withMessage('Each dummy ID must be a positive integer'),
  body('chequeNumber').optional().isString().withMessage('Cheque number must be a string'),
  body('completedAt').optional().isString().withMessage('Completed date must be a string'),
  body('comment').optional().isString().withMessage('Comment must be a string')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }
    const { dummyIds, chequeNumber, completedAt, comment } = req.body;
    const completedDate = completedAt ? new Date(completedAt) : new Date();
    const updates = {
      status: 'completed',
      completedAt: completedDate,
      chequeNumber: chequeNumber != null && String(chequeNumber).trim() !== '' ? String(chequeNumber).trim() : null,
      completionComment: comment != null && String(comment).trim() !== '' ? String(comment).trim() : null
    };
    const results = { updated: [], notFound: [], notPending: [] };
    for (const id of dummyIds) {
      const row = await DummyTransaction.findByPk(id);
      if (!row) {
        results.notFound.push(id);
        continue;
      }
      if (String(row.status || '').toLowerCase() !== 'pending') {
        results.notPending.push(id);
        continue;
      }
      await row.update(updates);
      results.updated.push(id);
    }
    return res.json({
      success: true,
      message: `${results.updated.length} dummy transaction(s) marked complete`,
      data: results
    });
  } catch (error) {
    console.error('Complete dummy transactions error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// Get single dummy transaction
router.get('/:id', async (req, res) => {
    try {
        const transaction = await DummyTransaction.findByPk(req.params.id);
        if (!transaction) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }
        res.json({
            success: true,
            data: transaction
        });
    } catch (error) {
        console.error('Error fetching dummy transaction:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
});

// Post dummy transaction — cashier is the user identified by userId from request body (no default/dummy user)
router.post('/', async (req, res) => {
    try {
        const {
            transactionId,
            userId,
            netTotal,
            total,
            paymentMethod,
            notes,
            mode,
            items,
            cashier,
            ...rest
        } = req.body;

        // Same rule as live POST /sales: credit/cheque (etc.) → pending; ignore client `status`.
        const derivedStatus = isDeferredPaymentMethod(paymentMethod) ? 'pending' : 'completed';

        // Determine if any item is a manual entry
        // Determine if any item is a manual entry (numeric ID products won't have startsWith)
        const hasManualEntry = items?.some(item =>
            item.isManualEntry ||
            (typeof item.productId === 'string' && item.productId.startsWith('DUM-')) ||
            (item.id && typeof item.id === 'string' && item.id.startsWith('DUM-'))
        );

        // Create new dummy transaction record; userId/cashier come from request (logged-in user), never defaulted to "Dummy User"
        const dummyTransaction = await DummyTransaction.create({
            transactionId: transactionId || `DUMMY-${Date.now()}`,
            userId: userId ?? null,
            totalAmount: netTotal || total || 0,
            paymentMethod: paymentMethod,
            status: derivedStatus,
            notes: notes,
            mode: mode || 'DUMMY',
            IsManualEntry: hasManualEntry || false,
            type: 'dummy sales',
            payload: { ...req.body, status: derivedStatus }
        });

        res.status(201).json({
            success: true,
            message: 'Dummy transaction recorded successfully',
            data: dummyTransaction
        });
    } catch (error) {
        console.error('Error recording dummy transaction:', error);
        console.error('Full Error Details:', JSON.stringify(error, Object.getOwnPropertyNames(error)));
        res.status(500).json({
            success: false,
            message: 'Failed to record dummy transaction',
            error: error.message
        });
    }
});

// Update dummy transaction
router.put('/:id', async (req, res) => {
    try {
        const transaction = await DummyTransaction.findByPk(req.params.id);
        if (!transaction) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }

        // Update the payload and other fields if provided
        const { payload, notes, status, paymentMethod } = req.body;

        const updateData = {};
        if (payload) updateData.payload = payload;
        if (notes !== undefined) updateData.notes = notes;
        if (status) updateData.status = status;
        if (paymentMethod) updateData.paymentMethod = paymentMethod;
        if (req.body.netTotal || req.body.totalAmount) {
            updateData.totalAmount = req.body.netTotal || req.body.totalAmount;
        }

        await transaction.update(updateData);

        res.json({
            success: true,
            message: 'Dummy transaction updated successfully',
            data: transaction
        });
    } catch (error) {
        console.error('Error updating dummy transaction:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
});

// Delete dummy transaction
router.delete('/:id', async (req, res) => {
    try {
        const transaction = await DummyTransaction.findByPk(req.params.id);
        if (!transaction) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }
        await transaction.destroy();
        res.json({ success: true, message: 'Transaction deleted' });
    } catch (error) {
        console.error('Error deleting dummy transaction:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
});

// Mark dummy receipt as printed
router.patch('/:id/print', async (req, res) => {
    try {
        const transaction = await DummyTransaction.findByPk(req.params.id);
        if (!transaction) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }
        await transaction.update({ receiptPrinted: true });
        res.json({ success: true, message: 'Receipt marked as printed' });
    } catch (error) {
        console.error('Error updating receipt status:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
});

module.exports = router;
