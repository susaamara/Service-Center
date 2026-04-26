const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Transaction } = require('sequelize');
const auth = require('../middleware/auth');
const {
  Quotation,
  QuotationItem,
  Product,
  User,
  Customer,
  Sale,
  SaleItem,
  Inventory,
  ensureSaleUserAssociation
} = require('../models');
const { sequelize } = require('../config/database');
const { isDeferredPaymentMethod } = require('../utils/paymentDeferred');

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

function nextQuoteNumber() {
  return `QUO-${Date.now()}`;
}

async function replaceItemsAndTotals(quotation, itemsInput, headerDiscount, headerTax, t) {
  const items = Array.isArray(itemsInput) ? itemsInput : [];
  await QuotationItem.destroy({ where: { quotationId: quotation.id }, transaction: t });
  let subtotal = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
    const unitPrice = Math.max(0, parseFloat(it.unitPrice) || 0);
    const disc = Math.max(0, parseFloat(it.discountAmount) || 0);
    const lineTotal = Math.max(0, qty * unitPrice - disc);
    subtotal += lineTotal;
    const productName = String(it.productName || '').trim() || 'Item';
    const rawPid = it.productId;
    const productId =
      rawPid != null && rawPid !== '' ? parseInt(rawPid, 10) : NaN;
    await QuotationItem.create(
      {
        quotationId: quotation.id,
        productId: Number.isFinite(productId) && productId > 0 ? productId : null,
        productName,
        quantity: qty,
        unitPrice,
        discountAmount: disc,
        lineTotal,
        description: it.description ? String(it.description).trim() : null,
        sortOrder: i
      },
      { transaction: t }
    );
  }
  const discountAmount = Math.max(0, parseFloat(headerDiscount) || 0);
  const taxAmount = Math.max(0, parseFloat(headerTax) || 0);
  const netAmount = Math.max(0, subtotal - discountAmount + taxAmount);
  await quotation.update({ subtotal, discountAmount, taxAmount, netAmount }, { transaction: t });
}

async function copyCustomerToQuotation(quotation, customerId, t) {
  if (!customerId) return;
  const cust = await Customer.findByPk(customerId, { transaction: t });
  if (!cust) return;
  await quotation.update(
    {
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone || null,
      customerEmail: cust.email || null,
      customerAddress: cust.address || null
    },
    { transaction: t }
  );
}

const includeDetail = [
  {
    model: QuotationItem,
    as: 'items',
    separate: true,
    order: [['sortOrder', 'ASC']],
    include: [
      {
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'barcode'],
        required: false
      }
    ]
  }
];

// GET /api/quotations
router.get('/', auth, async (req, res) => {
  try {
    const { status, limit } = req.query;
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 80, 1), 200);
    const where = {};
    if (status && String(status).trim()) {
      where.status = String(status).trim().toLowerCase();
    }
    const rows = await Quotation.findAll({
      where,
      limit: limitNum,
      include: includeDetail,
      order: [['createdAt', 'DESC']]
    });
    const userIds = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
    const users = userIds.length
      ? await User.findAll({
          where: { id: userIds },
          attributes: ['id', 'firstName', 'lastName', 'username']
        })
      : [];
    const userById = Object.fromEntries(users.map((u) => [u.id, u.get({ plain: true })]));
    const data = rows.map((r) => {
      const plain = r.get({ plain: true });
      plain.user = userById[r.userId] || null;
      return plain;
    });
    res.json({ success: true, count: data.length, data });
  } catch (err) {
    console.error('Quotations list:', err.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/quotations/:id
router.get('/:id', auth, async (req, res) => {
  try {
    const row = await Quotation.findByPk(req.params.id, { include: includeDetail });
    if (!row) {
      return res.status(404).json({ success: false, message: 'Quotation not found' });
    }
    const cashier = await User.findByPk(row.userId, {
      attributes: ['id', 'firstName', 'lastName', 'username']
    });
    const plain = row.get({ plain: true });
    plain.user = cashier ? cashier.get({ plain: true }) : null;
    res.json({ success: true, data: plain });
  } catch (err) {
    console.error('Quotation get:', err.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// POST /api/quotations
router.post(
  '/',
  auth,
  [
    body('items').optional().isArray(),
    body('items.*.productName').optional().isString(),
    body('items.*.quantity').optional().isInt({ min: 1 }),
    body('items.*.unitPrice').optional().isFloat({ min: 0 })
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
      }
      const {
        customerId,
        customerName,
        customerPhone,
        customerEmail,
        customerAddress,
        validUntil,
        notes,
        discountAmount = 0,
        taxAmount = 0,
        items = []
      } = req.body;

      const result = await sequelize.transaction(async (t) => {
        const q = await Quotation.create(
          {
            quoteNumber: nextQuoteNumber(),
            userId,
            customerId: customerId ? parseInt(customerId, 10) : null,
            customerName: customerName ? String(customerName).trim() : null,
            customerPhone: customerPhone ? String(customerPhone).trim() : null,
            customerEmail: customerEmail ? String(customerEmail).trim() : null,
            customerAddress: customerAddress ? String(customerAddress).trim() : null,
            status: 'draft',
            validUntil: validUntil ? String(validUntil).slice(0, 10) : null,
            notes: notes ? String(notes).trim() : null,
            discountAmount: 0,
            taxAmount: 0,
            subtotal: 0,
            netAmount: 0
          },
          { transaction: t }
        );
        if (customerId) {
          await copyCustomerToQuotation(q, parseInt(customerId, 10), t);
          await q.reload({ transaction: t });
        }
        await replaceItemsAndTotals(q, items, discountAmount, taxAmount, t);
        await q.reload({ transaction: t, include: includeDetail });
        return q;
      });

      res.status(201).json({ success: true, data: result.get({ plain: true }) });
    } catch (err) {
      console.error('Quotation create:', err.message);
      res.status(500).json({ success: false, message: err.message || 'Server Error' });
    }
  }
);

// PUT /api/quotations/:id
router.put('/:id', auth, async (req, res) => {
  try {
    const q = await Quotation.findByPk(req.params.id);
    if (!q) {
      return res.status(404).json({ success: false, message: 'Quotation not found' });
    }
    if (q.status === 'converted' || q.convertedSaleId) {
      return res.status(400).json({ success: false, message: 'Cannot edit a converted quotation' });
    }

    const {
      customerId,
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      validUntil,
      notes,
      discountAmount,
      taxAmount,
      items,
      status
    } = req.body;

    await sequelize.transaction(async (t) => {
      const updates = {};
      if (customerName !== undefined) updates.customerName = customerName ? String(customerName).trim() : null;
      if (customerPhone !== undefined) updates.customerPhone = customerPhone ? String(customerPhone).trim() : null;
      if (customerEmail !== undefined) updates.customerEmail = customerEmail ? String(customerEmail).trim() : null;
      if (customerAddress !== undefined) {
        updates.customerAddress = customerAddress ? String(customerAddress).trim() : null;
      }
      if (validUntil !== undefined) {
        updates.validUntil = validUntil ? String(validUntil).slice(0, 10) : null;
      }
      if (notes !== undefined) updates.notes = notes ? String(notes).trim() : null;
      if (customerId !== undefined) {
        updates.customerId = customerId ? parseInt(customerId, 10) : null;
      }
      if (status !== undefined) {
        const s = String(status).toLowerCase();
        if (['draft', 'sent', 'accepted', 'declined', 'expired'].includes(s)) {
          updates.status = s;
        }
      }
      await q.update(updates, { transaction: t });
      if (customerId) {
        await copyCustomerToQuotation(q, parseInt(customerId, 10), t);
        await q.reload({ transaction: t });
      }
      if (items !== undefined) {
        await replaceItemsAndTotals(
          q,
          items,
          discountAmount !== undefined ? discountAmount : q.discountAmount,
          taxAmount !== undefined ? taxAmount : q.taxAmount,
          t
        );
      } else if (discountAmount !== undefined || taxAmount !== undefined) {
        const sub = parseFloat(q.subtotal) || 0;
        const d = Math.max(0, parseFloat(discountAmount !== undefined ? discountAmount : q.discountAmount) || 0);
        const tx = Math.max(0, parseFloat(taxAmount !== undefined ? taxAmount : q.taxAmount) || 0);
        await q.update({ discountAmount: d, taxAmount: tx, netAmount: Math.max(0, sub - d + tx) }, { transaction: t });
      }
    });

    const fresh = await Quotation.findByPk(q.id, { include: includeDetail });
    res.json({ success: true, data: fresh.get({ plain: true }) });
  } catch (err) {
    console.error('Quotation update:', err.message);
    res.status(500).json({ success: false, message: err.message || 'Server Error' });
  }
});

// PATCH /api/quotations/:id/status
router.patch('/:id/status', auth, [body('status').isString()], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }
    const q = await Quotation.findByPk(req.params.id);
    if (!q) {
      return res.status(404).json({ success: false, message: 'Quotation not found' });
    }
    if (q.status === 'converted' || q.convertedSaleId) {
      return res.status(400).json({ success: false, message: 'Quotation already converted' });
    }
    const s = String(req.body.status).toLowerCase();
    if (!['draft', 'sent', 'accepted', 'declined', 'expired'].includes(s)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    await q.update({ status: s });
    res.json({ success: true, data: q.get({ plain: true }) });
  } catch (err) {
    console.error('Quotation status:', err.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// DELETE /api/quotations/:id — draft only
router.delete('/:id', auth, async (req, res) => {
  try {
    const q = await Quotation.findByPk(req.params.id);
    if (!q) {
      return res.status(404).json({ success: false, message: 'Quotation not found' });
    }
    if (q.status !== 'draft') {
      return res.status(400).json({ success: false, message: 'Only draft quotations can be deleted' });
    }
    await sequelize.transaction(async (t) => {
      await QuotationItem.destroy({ where: { quotationId: q.id }, transaction: t });
      await q.destroy({ transaction: t });
    });
    res.json({ success: true, message: 'Quotation deleted' });
  } catch (err) {
    console.error('Quotation delete:', err.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// POST /api/quotations/:id/convert-to-sale
router.post(
  '/:id/convert-to-sale',
  auth,
  [body('paymentMethod').isString().withMessage('paymentMethod is required')],
  async (req, res) => {
    try {
      ensureSaleUserAssociation();
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }
      const saleUserId = req.user?.id ? parseInt(req.user.id, 10) : null;
      if (!saleUserId) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
      }

      const q = await Quotation.findByPk(req.params.id, {
        include: [{ model: QuotationItem, as: 'items' }]
      });
      if (!q) {
        return res.status(404).json({ success: false, message: 'Quotation not found' });
      }
      if (q.status === 'converted' || q.convertedSaleId) {
        return res.status(400).json({ success: false, message: 'Already converted' });
      }

      const saleLines = (q.items || []).filter((i) => i.productId != null);
      if (saleLines.length === 0) {
        return res.status(400).json({
          success: false,
          message:
            'No catalog lines to sell. Add products to each line (not only free-text) before converting.'
        });
      }

      const paymentMethod = String(req.body.paymentMethod || 'cash').trim();
      const tenderedAmount = req.body.tenderedAmount;
      const change = req.body.change;
      const sb = req.body.status !== undefined ? String(req.body.status).trim().toLowerCase() : '';
      let status;
      if (sb === 'void') {
        status = 'void';
      } else {
        status = isDeferredPaymentMethod(paymentMethod) ? 'pending' : 'completed';
      }

      const user = await User.findByPk(saleUserId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const subtotal = parseFloat(q.subtotal) || 0;
      const discountAmount = parseFloat(q.discountAmount) || 0;
      const taxAmount = parseFloat(q.taxAmount) || 0;
      const netAmount = parseFloat(q.netAmount) || 0;

      const sortedItems = [...saleLines].sort(
        (a, b) => parseInt(a.productId, 10) - parseInt(b.productId, 10)
      );

      const newSale = await runWithDeadlockRetry(() =>
        sequelize.transaction(async (t) => {
          const transactionId = `TXN-${Date.now()}`;
          const saleRow = await Sale.create(
            {
              transactionId,
              userId: saleUserId,
              totalAmount: subtotal,
              discountAmount,
              taxAmount,
              netAmount,
              paymentMethod,
              status,
              type: 'sale',
              notes: q.notes ? `Quote ${q.quoteNumber}\n${q.notes}` : `Quote ${q.quoteNumber}`,
              customerName: q.customerName,
              customerPhone: q.customerPhone,
              customerEmail: q.customerEmail,
              customerAddress: q.customerAddress,
              tenderedAmount: tenderedAmount ?? null,
              change: change ?? null
            },
            { transaction: t }
          );

          for (const line of sortedItems) {
            const productId = parseInt(line.productId, 10);
            const qty = Math.max(1, parseInt(line.quantity, 10) || 1);
            const unitPrice = parseFloat(line.unitPrice) || 0;
            const lineDisc = parseFloat(line.discountAmount) || 0;

            const product = await Product.findByPk(productId, { transaction: t });
            if (!product) {
              throw new Error(`Product ${productId} not found`);
            }

            await SaleItem.create(
              {
                saleId: saleRow.id,
                productId,
                quantity: qty,
                unitPrice,
                totalPrice: qty * unitPrice,
                discountAmount: lineDisc
              },
              { transaction: t }
            );

            let inventory = await Inventory.findOne({
              where: { productId },
              order: [['id', 'ASC']],
              transaction: t,
              lock: Transaction.LOCK.UPDATE
            });
            const currentQty = Number(inventory?.quantity) || 0;
            if (inventory) {
              await inventory.update(
                { quantity: currentQty - qty, updatedById: saleUserId },
                { transaction: t }
              );
            } else {
              inventory = await Inventory.create(
                { productId, quantity: 0, updatedById: saleUserId },
                { transaction: t }
              );
              await inventory.update(
                { quantity: 0 - qty, updatedById: saleUserId },
                { transaction: t }
              );
            }
          }

          await q.update(
            { status: 'converted', convertedSaleId: saleRow.id },
            { transaction: t }
          );

          return saleRow;
        })
      );

      const payload = await Sale.findByPk(newSale.id, {
        include: [
          {
            model: SaleItem,
            as: 'items',
            include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'barcode'] }]
          }
        ]
      });

      res.status(201).json({
        success: true,
        message: 'Quotation converted to sale',
        data: { sale: payload.get({ plain: true }), quotationId: q.id }
      });
    } catch (err) {
      console.error('Convert quotation:', err.message);
      res.status(500).json({ success: false, message: err.message || 'Server Error' });
    }
  }
);

module.exports = router;
