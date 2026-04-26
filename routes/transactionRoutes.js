const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Sale, GRN, User, Supplier, DummyTransaction } = require('../models');
const auth = require('../middleware/auth');

// @route   GET api/transactions
// @desc    Get aggregated transactions (Sales, Returns, GRNs, Dummy)
// @access  Private
router.get('/', auth, async (req, res) => {
    try {
        const { startDate, endDate, type, search, status: statusFilter, paymentMethod: paymentMethodFilter, customer: customerFilter, limit: limitParam = 500 } = req.query;
        const limit = Math.min(1000, Math.max(1, parseInt(limitParam, 10) || 500));

        const saleConditions = [];
        const whereGRN = { status: { [Op.ne]: 'cancelled' } };
        const whereDummy = {};

        // Status / payment for dummy (non-inventory) rows — same filter semantics as live sales
        if (statusFilter && String(statusFilter).trim().toLowerCase() !== 'all') {
            const s = String(statusFilter).trim().toLowerCase();
            if (['pending', 'completed', 'void'].includes(s)) {
                whereDummy.status = { [Op.iLike]: s };
            }
        }
        if (paymentMethodFilter && String(paymentMethodFilter).trim().toLowerCase() !== 'all') {
            const pm = String(paymentMethodFilter).trim().toLowerCase();
            if (['cash', 'card', 'digital', 'cheque', 'credit', 'debit'].includes(pm)) {
                whereDummy.paymentMethod = { [Op.iLike]: pm };
            }
        }

        // Type filter for Sales/Returns: only fetch sale or return records when type is specified
        const typeVal = type && String(type).trim().toLowerCase();
        if (typeVal === 'sale' || typeVal === 'return' || typeVal === 'quotation') {
            saleConditions.push({ type: typeVal });
        }

        // Status filter for Sales/Returns (pending, completed, void) - case-insensitive
        if (statusFilter && String(statusFilter).trim().toLowerCase() !== 'all') {
            const s = String(statusFilter).trim().toLowerCase();
            if (['pending', 'completed', 'void'].includes(s)) {
                saleConditions.push({ status: { [Op.iLike]: s } });
            }
        }

        // Payment method filter for Sales/Returns (cash, card, digital, cheque, credit, debit)
        if (paymentMethodFilter && String(paymentMethodFilter).trim().toLowerCase() !== 'all') {
            const pm = String(paymentMethodFilter).trim().toLowerCase();
            if (['cash', 'card', 'digital', 'cheque', 'credit', 'debit'].includes(pm)) {
                saleConditions.push({ paymentMethod: { [Op.iLike]: pm } });
            }
        }

        // Customer filter: filter by customer name OR phone (Sales/Returns only)
        const customerTrimmed = customerFilter && String(customerFilter).trim();
        if (customerTrimmed) {
            const likeOp = Op.iLike || Op.like;
            const pattern = `%${customerTrimmed}%`;
            saleConditions.push({
                [Op.or]: [
                    { customerName: { [likeOp]: pattern } },
                    { customerPhone: { [likeOp]: pattern } }
                ]
            });
        }

        // When status or paymentMethod filter is on, we will skip date filter for sales so results are not empty (show all-time matching sales)
        const statusOrPaymentFilterActive =
            (statusFilter && String(statusFilter).trim().toLowerCase() !== 'all') ||
            (paymentMethodFilter && String(paymentMethodFilter).trim().toLowerCase() !== 'all');

        // Date Filtering – parse as UTC so the same calendar day works in any timezone (DB usually stores UTC)
        let dateStart, dateEnd;
        const searchTrimmed = search && String(search).trim();
        const hasSearch = !!searchTrimmed;
        const searchLooksLikeTxnId = hasSearch && /^TXN-[\d-]+$/i.test(searchTrimmed);
        const applyDateToSales = !searchLooksLikeTxnId && !statusOrPaymentFilterActive;
        const applyDateToDummy = !searchLooksLikeTxnId && !statusOrPaymentFilterActive;

        const parseDateUTC = (dateStr) => {
            if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) return null;
            return new Date(String(dateStr).trim() + 'T00:00:00.000Z');
        };
        const endOfDayUTC = (dateStr) => {
            if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) return null;
            return new Date(String(dateStr).trim() + 'T23:59:59.999Z');
        };

        const rangeStart = startDate ? parseDateUTC(startDate) : null;
        const rangeEnd = endDate ? endOfDayUTC(endDate) : null;

        if (rangeStart && rangeEnd) {
            dateStart = rangeStart;
            dateEnd = rangeEnd;
            if (applyDateToSales) saleConditions.push({ createdAt: { [Op.between]: [dateStart, dateEnd] } });
            whereGRN.receivedDate = { [Op.between]: [dateStart, dateEnd] };
            if (applyDateToDummy) whereDummy.createdAt = { [Op.between]: [dateStart, dateEnd] };
        } else if (rangeStart) {
            dateStart = rangeStart;
            if (applyDateToSales) saleConditions.push({ createdAt: { [Op.gte]: dateStart } });
            whereGRN.receivedDate = { [Op.gte]: dateStart };
            if (applyDateToDummy) whereDummy.createdAt = { [Op.gte]: dateStart };
        }

        // Search Filtering (use iLike for case-insensitive on PostgreSQL)
        if (hasSearch) {
            const searchPattern = `%${searchTrimmed}%`;
            const likeOp = Op.iLike || Op.like;
            saleConditions.push({
                [Op.or]: [
                    { transactionId: { [likeOp]: searchPattern } },
                    { customerName: { [likeOp]: searchPattern } },
                    { customerPhone: { [likeOp]: searchPattern } }
                ]
            });
            whereGRN[Op.or] = [
                { grnNumber: { [likeOp]: searchPattern } },
                { invoiceNumber: { [likeOp]: searchPattern } },
                { '$supplier.name$': { [likeOp]: searchPattern } }
            ];
            whereDummy.transactionId = { [likeOp]: searchPattern };
        }

        const whereSale = saleConditions.length > 0 ? { [Op.and]: saleConditions } : {};

        // When status or paymentMethod filter is applied, GRNs are excluded; Sales/Returns and Dummy use the same filters
        // Initialize arrays
        let sales = [];
        let returns = []; // Returns are sales with type='return'
        let grns = [];
        let dummies = [];

        const fetchSales = !type || type === 'all' || type === 'sale' || type === 'return' || type === 'quotation';
        const fetchGRNs = (!type || type === 'all' || type === 'grn') && !statusOrPaymentFilterActive;
        const fetchDummies = !type || type === 'all' || type === 'dummy';

        if (fetchSales) {
            const allSales = await Sale.findAll({
                where: whereSale,
                order: [['createdAt', 'DESC']],
                limit: parseInt(limit)
            });
            const saleUserIds = [...new Set(allSales.map((s) => s.userId).filter(Boolean))];
            const saleUsers = saleUserIds.length
                ? await User.findAll({
                    where: { id: saleUserIds },
                    attributes: ['id', 'firstName', 'lastName']
                  })
                : [];
            const userById = Object.fromEntries(saleUsers.map((u) => [u.id, u.get({ plain: true })]));

            // Split into Sales, Returns and Quotations
            sales = allSales.filter(s => s.type === 'sale').map(s => {
                const sid = parseInt(s.id, 10);
                return {
                    id: Number.isFinite(sid) ? sid : s.id,
                    saleId: Number.isFinite(sid) ? sid : s.id,
                    type: 'SALE',
                    reference: s.transactionId,
                    date: s.createdAt,
                    entity: (s.customerName && s.customerName.trim()) ? s.customerName.trim() : `${(userById[s.userId]?.firstName || '')} ${(userById[s.userId]?.lastName || '')}`.trim() || 'System',
                    customerPhone: s.customerPhone || null,
                    amount: parseFloat(s.netAmount),
                    discountAmount: parseFloat(s.discountAmount || 0),
                    paymentMethod: s.paymentMethod,
                    status: s.status,
                    notes: s.customerNotes || s.notes,
                    completedAt: s.completedAt,
                    chequeNumber: s.chequeNumber,
                    completionComment: s.completionComment
                };
            });

            const quotations = allSales.filter(s => (String(s.type || '').toLowerCase() === 'quotation')).map(s => {
                const sid = parseInt(s.id, 10);
                return {
                    id: Number.isFinite(sid) ? sid : s.id,
                    saleId: Number.isFinite(sid) ? sid : s.id,
                    type: 'QUOTATION',
                    reference: s.transactionId,
                    date: s.createdAt,
                    entity: (s.customerName && s.customerName.trim()) ? s.customerName.trim() : `${(userById[s.userId]?.firstName || '')} ${(userById[s.userId]?.lastName || '')}`.trim() || 'System',
                    customerPhone: s.customerPhone || null,
                    amount: parseFloat(s.netAmount),
                    discountAmount: parseFloat(s.discountAmount || 0),
                    paymentMethod: s.paymentMethod,
                    status: s.status,
                    notes: s.customerNotes || s.notes,
                    completedAt: s.completedAt,
                    chequeNumber: s.chequeNumber,
                    completionComment: s.completionComment
                };
            });

            returns = allSales.filter(s => s.type === 'return').map(s => {
                const sid = parseInt(s.id, 10);
                return {
                    id: Number.isFinite(sid) ? sid : s.id,
                    saleId: Number.isFinite(sid) ? sid : s.id,
                    type: 'RETURN',
                    reference: s.transactionId,
                    date: s.createdAt,
                    entity: (s.customerName && s.customerName.trim()) ? s.customerName.trim() : `${(userById[s.userId]?.firstName || '')} ${(userById[s.userId]?.lastName || '')}`.trim() || 'System',
                    customerPhone: s.customerPhone || null,
                    amount: parseFloat(s.netAmount),
                    discountAmount: parseFloat(s.discountAmount || 0),
                    paymentMethod: s.paymentMethod,
                    status: s.status,
                    notes: s.customerNotes || s.notes,
                    completedAt: s.completedAt,
                    chequeNumber: s.chequeNumber,
                    completionComment: s.completionComment
                };
            });

            // Merge quotations into results list later
            sales = [...sales, ...quotations];
        }

        if (fetchGRNs) {
            const allGRNs = await GRN.findAll({
                where: whereGRN,
                include: [{ model: Supplier, as: 'supplier', attributes: ['name'] }],
                order: [['receivedDate', 'DESC']],
                limit: parseInt(limit)
            });

            grns = allGRNs.map(g => {
                const gid = parseInt(g.id, 10);
                return {
                    id: Number.isFinite(gid) ? gid : g.id,
                    type: 'GRN',
                    reference: g.grnNumber,
                    date: g.receivedDate || g.createdAt,
                    entity: g.supplier?.name || 'Unknown Supplier',
                    amount: parseFloat(g.totalCost),
                    paymentMethod: 'credit',
                    status: g.status,
                    notes: g.notes
                };
            });
        }

        if (fetchDummies) {
            const allDummies = await DummyTransaction.findAll({
                where: whereDummy,
                order: [['createdAt', 'DESC']],
                limit: parseInt(limit)
            });
            dummies = allDummies.map(d => {
                const plain = typeof d.get === 'function' ? d.get({ plain: true }) : d;
                const rawId = plain.id != null ? plain.id : d.id;
                const nid = parseInt(rawId, 10);
                const amt = plain.payload?.netTotal != null ? parseFloat(plain.payload.netTotal) : parseFloat(plain.totalAmount);
                return {
                    id: Number.isFinite(nid) ? nid : rawId,
                    type: 'DUMMY',
                    reference: plain.transactionId,
                    date: plain.createdAt,
                    entity: (plain.payload && plain.payload.customerName) ? String(plain.payload.customerName).trim() : 'Dummy',
                    customerPhone: plain.payload?.customerPhone ? String(plain.payload.customerPhone).trim() : null,
                    amount: amt,
                    discountAmount: 0,
                    paymentMethod: plain.paymentMethod || 'cash',
                    status: plain.status || 'completed',
                    notes: plain.payload?.customerNotes || plain.notes,
                    completedAt: plain.completedAt,
                    chequeNumber: plain.chequeNumber,
                    completionComment: plain.completionComment
                };
            });
        }

        // Combine and Filter
        let transactions = [];
        if (!type || type === 'all') {
            transactions = [...sales, ...returns, ...grns, ...dummies];
        } else if (type === 'sale') {
            transactions = sales;
        } else if (type === 'return') {
            transactions = returns;
        } else if (type === 'grn') {
            transactions = grns;
        } else if (type === 'dummy') {
            transactions = dummies;
        }

        // Sort Combined Data
        transactions.sort((a, b) => new Date(b.date) - new Date(a.date));

        // Limit (Re-apply limit after merging if needed, though we limited fetching)
        // For large datasets this "fetch all then merge" is not optimal, but for < 1000 items it's fine.
        if (limit) {
            transactions = transactions.slice(0, parseInt(limit));
        }

        // Calculate Summaries
        const summary = {
            totalSales: sales.reduce((sum, item) => sum + item.amount, 0),
            totalReturns: returns.reduce((sum, item) => sum + item.amount, 0),
            totalGRN: grns.reduce((sum, item) => sum + item.amount, 0),
            totalDummy: dummies.reduce((sum, item) => sum + item.amount, 0),
            countSales: sales.length,
            countReturns: returns.length,
            countGRN: grns.length,
            countDummy: dummies.length
        };

        res.json({
            success: true,
            data: transactions,
            summary
        });

    } catch (error) {
        console.error('Error fetching transactions:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

module.exports = router;
