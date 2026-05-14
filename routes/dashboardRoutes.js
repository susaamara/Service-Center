const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { Product, Sale, User, Inventory, DummyTransaction } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');

// Get dashboard statistics
router.get('/', auth, async (req, res) => {
  try {
    const { mode = 'LIVE' } = req.query;
    const isDummy = mode === 'DUMMY';
    const isFull = mode === 'FULL'; // LIVE + dummy sales combined
    const isFast = mode === 'FAST'; // minimal KPIs only (fastest)

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    let dashboardData = {};

    if (isDummy) {
      const { DummyTransaction } = require('../models');

      const todaySales = await DummyTransaction.sum('totalAmount', {
        where: {
          createdAt: { [Op.gte]: startOfToday },
          mode: 'DUMMY'
        }
      }) || 0;

      const totalProducts = await Product.count();
      const totalUsers = await User.count();
      const lowStockItems = await Inventory.count({
        where: { quantity: { [Op.lt]: 5 } }
      });

      const weeklySales = await DummyTransaction.findAll({
        attributes: [
          [sequelize.fn('DATE', sequelize.col('createdAt')), 'date'],
          [sequelize.fn('SUM', sequelize.col('totalAmount')), 'total']
        ],
        where: {
          createdAt: { [Op.gte]: sevenDaysAgo },
          mode: 'DUMMY'
        },
        group: [sequelize.fn('DATE', sequelize.col('createdAt'))],
        order: [[sequelize.fn('DATE', sequelize.col('createdAt')), 'ASC']],
        raw: true
      });

      const recentSales = await DummyTransaction.findAll({
        where: { mode: 'DUMMY' },
        limit: 5,
        order: [['createdAt', 'DESC']]
      });

      const paymentStats = await DummyTransaction.findAll({
        attributes: [
          ['paymentMethod', 'paymentMethod'],
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [sequelize.fn('SUM', sequelize.col('totalAmount')), 'total']
        ],
        where: { mode: 'DUMMY' },
        group: ['paymentMethod'],
        raw: true
      });

      dashboardData = {
        summary: { todaySales: parseFloat(todaySales), totalProducts, totalUsers, lowStockItems },
        weeklySales: weeklySales.map(ws => ({ date: ws.date, total: parseFloat(ws.total || 0) })),
        topProducts: [],
        recentSales: recentSales.map(s => ({
          id: s.transactionId,
          date: s.createdAt,
          amount: s.totalAmount,
          method: s.paymentMethod,
          cashier: 'Dummy User'
        })),
        paymentStats: paymentStats.map(ps => ({
          method: ps.paymentMethod || ps.payment_method,
          count: parseInt(ps.count),
          total: parseFloat(ps.total || 0).toFixed(2)
        }))
      };
    } else if (isFast) {
      // FAST mode: minimal KPIs only (avoid heavy joins and group-bys)
      const settled = await Promise.allSettled([
        Sale.sum('netAmount', {
          where: {
            createdAt: { [Op.gte]: startOfToday },
            status: 'completed'
          }
        }),
        Product.count(),
        User.count(),
        Inventory.count({ where: { quantity: { [Op.lt]: 5 } } }),
      ]);

      const pick = (idx, fallback) => (settled[idx] && settled[idx].status === 'fulfilled' ? settled[idx].value : fallback);
      const todaySales = parseFloat(pick(0, 0)) || 0;
      const totalProducts = pick(1, 0) || 0;
      const totalUsers = pick(2, 0) || 0;
      const lowStockItems = pick(3, 0) || 0;

      dashboardData = {
        summary: { todaySales, totalProducts, totalUsers, lowStockItems },
        weeklySales: [],
        topProducts: [],
        recentSales: [],
        paymentStats: []
      };
    } else {
      // Run all dashboard queries in parallel; failures are isolated so one bad query does not 500 the whole dashboard
      const settled = await Promise.allSettled([
        Sale.sum('netAmount', {
          where: {
            createdAt: { [Op.gte]: startOfToday },
            status: 'completed'
          }
        }),
        sequelize.query(
          `SELECT COALESCE(SUM((si.unit_price - COALESCE(p.cost_price, 0)) * si.quantity), 0)::float AS profit
           FROM sale_items si
           INNER JOIN products p ON si.product_id = p.id
           INNER JOIN sales s ON si.sale_id = s.id
           WHERE s.created_at >= :startOfToday AND s.status = 'completed'`,
          { type: sequelize.QueryTypes.SELECT, replacements: { startOfToday } }
        ),
        Product.count(),
        User.count(),
        Inventory.count({ where: { quantity: { [Op.lt]: 5 } } }),
        Sale.findAll({
          attributes: [
            [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('created_at')), 'date'],
            [sequelize.fn('SUM', sequelize.col('net_amount')), 'total']
          ],
          where: {
            createdAt: { [Op.gte]: sevenDaysAgo },
            status: 'completed'
          },
          group: [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('created_at'))],
          order: [[sequelize.fn('DATE_TRUNC', 'day', sequelize.col('created_at')), 'ASC']],
          raw: true
        }),
        sequelize.query(
          `SELECT p.name,
                  p.selling_price AS "sellingPrice",
                  SUM(si.quantity)::float AS "totalQuantity"
           FROM sale_items si
           INNER JOIN products p ON si.product_id = p.id
           INNER JOIN sales s ON si.sale_id = s.id
           WHERE s.status = 'completed' AND s.created_at >= :thirtyDaysAgo
           GROUP BY p.id, p.name, p.selling_price
           ORDER BY SUM(si.quantity) DESC
           LIMIT 5`,
          { type: sequelize.QueryTypes.SELECT, replacements: { thirtyDaysAgo } }
        ),
        (async () => {
          const recentRows = await Sale.findAll({
            limit: 5,
            order: [['createdAt', 'DESC']],
            attributes: ['transactionId', 'createdAt', 'netAmount', 'paymentMethod', 'userId']
          });
          const ids = [...new Set(recentRows.map((r) => r.userId).filter(Boolean))];
          const users = ids.length
            ? await User.findAll({ where: { id: ids }, attributes: ['id', 'username'] })
            : [];
          const byId = Object.fromEntries(users.map((u) => [u.id, u.username]));
          return recentRows.map((s) => ({
            transactionId: s.transactionId,
            createdAt: s.createdAt,
            netAmount: s.netAmount,
            paymentMethod: s.paymentMethod,
            cashierUsername: byId[s.userId] || null
          }));
        })(),
        Sale.findAll({
          attributes: [
            ['payment_method', 'paymentMethod'],
            [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
            [sequelize.fn('SUM', sequelize.col('net_amount')), 'total']
          ],
          where: { status: 'completed', createdAt: { [Op.gte]: thirtyDaysAgo } },
          group: ['payment_method'],
          raw: true
        })
      ]);

      const pick = (index, defaultValue, label) => {
        const r = settled[index];
        if (r.status === 'fulfilled') return r.value;
        console.error(`Dashboard LIVE query [${label}]:`, r.reason && r.reason.message ? r.reason.message : r.reason);
        return defaultValue;
      };

      const todaySalesResult = pick(0, null, 'todaySales');
      const todayProfitResult = pick(1, [], 'todayProfit');
      const totalProducts = pick(2, 0, 'totalProducts');
      const totalUsers = pick(3, 0, 'totalUsers');
      const lowStockItems = pick(4, 0, 'lowStockItems');
      const weeklySales = pick(5, [], 'weeklySales');
      const topProducts = pick(6, [], 'topProducts');
      const recentSales = pick(7, [], 'recentSales');
      const paymentStats = pick(8, [], 'paymentStats');

      let todaySales = parseFloat(todaySalesResult) || 0;
      const rawProfit = todayProfitResult && todayProfitResult[0] ? parseFloat(todayProfitResult[0].profit) : 0;
      const todayProfit = Number.isFinite(rawProfit) ? rawProfit : 0;

      let mergedWeeklySales = weeklySales.map(ws => ({ date: ws.date, total: parseFloat(ws.total || 0) }));
      let mergedRecentSales = recentSales.map(s => ({
        id: s.transactionId,
        date: s.createdAt,
        amount: s.netAmount,
        method: s.paymentMethod,
        cashier: s.cashierUsername || 'System',
        type: 'LIVE'
      }));
      let mergedPaymentStats = paymentStats.map(ps => ({
        method: ps.paymentMethod || ps.payment_method,
        count: parseInt(ps.count, 10) || 0,
        total: parseFloat(ps.total || 0)
      }));

      // FULL mode: add dummy sales to today, weekly, recent, and payment stats (never fail the whole request)
      if (isFull) {
        try {
          const dummySettled = await Promise.allSettled([
            DummyTransaction.sum('totalAmount', {
              where: { createdAt: { [Op.gte]: startOfToday }, mode: 'DUMMY' }
            }),
            DummyTransaction.findAll({
              attributes: [
                [sequelize.fn('DATE', sequelize.col('createdAt')), 'date'],
                [sequelize.fn('SUM', sequelize.col('totalAmount')), 'total']
              ],
              where: { createdAt: { [Op.gte]: sevenDaysAgo }, mode: 'DUMMY' },
              group: [sequelize.fn('DATE', sequelize.col('createdAt'))],
              order: [[sequelize.fn('DATE', sequelize.col('createdAt')), 'ASC']],
              raw: true
            }),
            DummyTransaction.findAll({
              where: { mode: 'DUMMY' },
              limit: 5,
              order: [['createdAt', 'DESC']]
            }),
            DummyTransaction.findAll({
              attributes: [
                ['paymentMethod', 'paymentMethod'],
                [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
                [sequelize.fn('SUM', sequelize.col('totalAmount')), 'total']
              ],
              where: { mode: 'DUMMY' },
              group: ['paymentMethod'],
              raw: true
            })
          ]);
          const dummyTodaySum = dummySettled[0].status === 'fulfilled' ? dummySettled[0].value : null;
          const dummyWeekly = dummySettled[1].status === 'fulfilled' ? dummySettled[1].value : [];
          const dummyRecent = dummySettled[2].status === 'fulfilled' ? dummySettled[2].value : [];
          const dummyPayment = dummySettled[3].status === 'fulfilled' ? dummySettled[3].value : [];
          dummySettled.forEach((r, i) => {
            if (r.status === 'rejected') {
              console.error(`Dashboard FULL dummy query [${i}]:`, r.reason && r.reason.message ? r.reason.message : r.reason);
            }
          });

          todaySales += parseFloat(dummyTodaySum) || 0;

          const weeklyByDate = {};
          mergedWeeklySales.forEach((ws) => {
            const key = ws.date instanceof Date ? ws.date.toISOString().slice(0, 10) : String(ws.date).slice(0, 10);
            weeklyByDate[key] = (weeklyByDate[key] || 0) + Number(ws.total || 0);
          });
          (dummyWeekly || []).forEach((ws) => {
            const key = ws.date instanceof Date ? ws.date.toISOString().slice(0, 10) : String(ws.date).slice(0, 10);
            weeklyByDate[key] = (weeklyByDate[key] || 0) + Number(ws.total || 0);
          });
          mergedWeeklySales = Object.entries(weeklyByDate)
            .map(([date, total]) => ({ date, total }))
            .sort((a, b) => new Date(a.date) - new Date(b.date));

          const dummyRecentMapped = (dummyRecent || []).map((s) => ({
            id: s.transactionId,
            date: s.createdAt,
            amount: s.totalAmount,
            method: s.paymentMethod || 'cash',
            cashier: (s.payload && s.payload.cashier) || 'Non-inventory',
            type: 'DUMMY'
          }));
          mergedRecentSales = [...mergedRecentSales, ...dummyRecentMapped]
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 5);

          const paymentByMethod = {};
          mergedPaymentStats.forEach((ps) => {
            const m = ps.method || 'cash';
            if (!paymentByMethod[m]) paymentByMethod[m] = { count: 0, total: 0 };
            paymentByMethod[m].count += Number(ps.count || 0);
            paymentByMethod[m].total += Number(ps.total || 0);
          });
          (dummyPayment || []).forEach((ps) => {
            const m = ps.paymentMethod || ps.payment_method || 'cash';
            if (!paymentByMethod[m]) paymentByMethod[m] = { count: 0, total: 0 };
            paymentByMethod[m].count += parseInt(ps.count, 10) || 0;
            paymentByMethod[m].total += parseFloat(ps.total || 0);
          });
          mergedPaymentStats = Object.entries(paymentByMethod).map(([method, v]) => ({
            method,
            count: Number(v.count || 0),
            total: Number(v.total || 0).toFixed(2)
          }));
        } catch (dummyErr) {
          console.error('Dashboard FULL mode merge failed:', dummyErr.message || dummyErr);
        }
      }

      dashboardData = {
        summary: {
          todaySales,
          todayProfit: Number.isFinite(todayProfit) ? parseFloat(todayProfit.toFixed(2)) : 0,
          totalProducts,
          totalUsers,
          lowStockItems
        },
        weeklySales: mergedWeeklySales,
        topProducts: (topProducts || []).map((row) => {
          const qty = parseFloat(row.totalQuantity) || 0;
          const price = parseFloat(row.sellingPrice) || 0;
          return {
            name: row.name || 'Unknown',
            quantity: parseInt(qty, 10),
            revenue: (qty * price).toFixed(2)
          };
        }),
        recentSales: mergedRecentSales,
        paymentStats: mergedPaymentStats
      };
    }

    res.json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    console.error('DASHBOARD ERROR:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard data',
      error: error.message
    });
  }
});

module.exports = router;
