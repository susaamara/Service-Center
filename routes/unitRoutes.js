const express = require('express');
const router = express.Router();
const { Unit, UnitConversion } = require('../models');
const unitConversionService = require('../services/unitConversionService');
const { sequelize } = require('../config/database');

/**
 * GET /api/units - List all units
 */
router.get('/', async (req, res) => {
  try {
    const units = await Unit.findAll({
      order: [['shortName', 'ASC']],
      attributes: ['id', 'unitName', 'shortName']
    });
    res.json({ success: true, data: units });
  } catch (err) {
    console.error('Units list error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/units/conversions - List all conversions
 */
router.get('/conversions', async (req, res) => {
  try {
    const conversions = await UnitConversion.findAll({
      attributes: ['id', 'fromUnitId', 'toUnitId', 'conversionFactor']
    });
    res.json({ success: true, data: conversions });
  } catch (err) {
    console.error('Conversions list error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/units/conversions - Create conversion
 * Body: { fromUnitId, toUnitId, conversionFactor }
 */
router.post('/conversions', async (req, res) => {
  try {
    const fromUnitId = parseInt(req.body?.fromUnitId, 10);
    const toUnitId = parseInt(req.body?.toUnitId, 10);
    const conversionFactor = Number(req.body?.conversionFactor);

    if (!fromUnitId || !toUnitId || fromUnitId <= 0 || toUnitId <= 0) {
      return res.status(400).json({ success: false, message: 'fromUnitId and toUnitId are required' });
    }
    if (fromUnitId === toUnitId) {
      return res.status(400).json({ success: false, message: 'fromUnitId and toUnitId must be different' });
    }
    if (!Number.isFinite(conversionFactor) || conversionFactor <= 0) {
      return res.status(400).json({ success: false, message: 'conversionFactor must be > 0' });
    }

    const [fromUnit, toUnit] = await Promise.all([
      Unit.findByPk(fromUnitId),
      Unit.findByPk(toUnitId)
    ]);
    if (!fromUnit || !toUnit) {
      return res.status(404).json({ success: false, message: 'Unit not found' });
    }

    const existing = await UnitConversion.findOne({ where: { fromUnitId, toUnitId } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Conversion already exists for this pair' });
    }

    const row = await UnitConversion.create({
      fromUnitId,
      toUnitId,
      conversionFactor: conversionFactor
    });
    return res.json({ success: true, data: row });
  } catch (err) {
    console.error('Conversion create error:', err);
    const msg =
      (typeof err?.message === 'string' && err.message.includes('unit_conversions_from_unit_id_to_unit_id'))
        ? 'Conversion already exists for this pair'
        : err.message;
    res.status(500).json({ success: false, message: msg });
  }
});

/**
 * DELETE /api/units/conversions/:id - Delete conversion
 */
router.delete('/conversions/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid id' });
    const row = await UnitConversion.findByPk(id);
    if (!row) return res.status(404).json({ success: false, message: 'Conversion not found' });
    await row.destroy();
    return res.json({ success: true });
  } catch (err) {
    console.error('Conversion delete error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/units/convert - Convert quantity between units
 * Body: { quantity, fromUnitId, toUnitId }
 */
router.post('/convert', async (req, res) => {
  try {
    const { quantity, fromUnitId, toUnitId } = req.body;
    const result = await unitConversionService.convert(quantity, fromUnitId, toUnitId);
    if (result.success) {
      res.json({ success: true, convertedQuantity: result.convertedQuantity });
    } else {
      res.status(400).json({ success: false, message: result.message });
    }
  } catch (err) {
    console.error('Convert error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/units - Create unit
 */
router.post('/', async (req, res) => {
  try {
    const { unitName, shortName } = req.body;
    if (!unitName || !shortName) {
      return res.status(400).json({ success: false, message: 'unitName and shortName required' });
    }
    const unit = await Unit.create({ unitName: unitName.trim(), shortName: shortName.trim() });
    res.json({ success: true, data: unit });
  } catch (err) {
    console.error('Unit create error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * PUT /api/units/:id - Update unit
 */
router.put('/:id', async (req, res) => {
  try {
    const unit = await Unit.findByPk(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });
    const { unitName, shortName } = req.body;
    if (unitName) unit.unitName = unitName.trim();
    if (shortName) unit.shortName = shortName.trim();
    await unit.save();
    res.json({ success: true, data: unit });
  } catch (err) {
    console.error('Unit update error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * DELETE /api/units/:id - Delete unit
 */
router.delete('/:id', async (req, res) => {
  try {
    const unit = await Unit.findByPk(req.params.id);
    if (!unit) return res.status(404).json({ success: false, message: 'Unit not found' });
    await unit.destroy();
    res.json({ success: true });
  } catch (err) {
    console.error('Unit delete error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/units/reconcile-stock - Run stored procedure to reconcile stock from sub-units
 */
router.post('/reconcile-stock', async (req, res) => {
  try {
    await sequelize.query('SELECT reconcile_product_stock_from_sub_units()');
    res.json({ success: true, message: 'Stock reconciliation completed' });
  } catch (err) {
    console.error('Reconcile stock error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
