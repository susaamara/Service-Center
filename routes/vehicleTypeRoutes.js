const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const auth = require('../middleware/auth');
const { VehicleType } = require('../models');

// GET /api/vehicle-types?search=
router.get('/', auth, async (req, res) => {
  try {
    const q = String(req.query.search || '').trim();
    const likeOp = Op.iLike || Op.like;
    const where = q ? { name: { [likeOp]: `%${q}%` } } : {};
    const rows = await VehicleType.findAll({
      where,
      order: [['name', 'ASC']]
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// POST /api/vehicle-types
router.post('/', auth, async (req, res) => {
  try {
    const { name, icon, defaultServiceKm, nextServiceMonths } = req.body || {};
    const n = String(name || '').trim();
    if (!n) return res.status(400).json({ success: false, message: 'Name is required' });
    const row = await VehicleType.create({
      name: n,
      icon: icon ? String(icon).trim() : null,
      defaultServiceKm: defaultServiceKm == null || defaultServiceKm === '' ? null : parseInt(defaultServiceKm, 10),
      nextServiceMonths: nextServiceMonths == null || nextServiceMonths === '' ? null : parseInt(nextServiceMonths, 10)
    });
    res.status(201).json({ success: true, data: row });
  } catch (err) {
    console.error(err);
    const msg = /unique/i.test(String(err?.message || '')) ? 'Vehicle type already exists' : 'Server Error';
    res.status(500).json({ success: false, message: msg });
  }
});

// PUT /api/vehicle-types/:id
router.put('/:id', auth, async (req, res) => {
  try {
    const row = await VehicleType.findByPk(req.params.id);
    if (!row) return res.status(404).json({ success: false, message: 'Vehicle type not found' });
    const { name, icon, defaultServiceKm, nextServiceMonths } = req.body || {};
    if (name !== undefined) row.name = String(name).trim() || row.name;
    if (icon !== undefined) row.icon = icon ? String(icon).trim() : null;
    if (defaultServiceKm !== undefined) row.defaultServiceKm = defaultServiceKm == null || defaultServiceKm === '' ? null : parseInt(defaultServiceKm, 10);
    if (nextServiceMonths !== undefined) row.nextServiceMonths = nextServiceMonths == null || nextServiceMonths === '' ? null : parseInt(nextServiceMonths, 10);
    await row.save();
    res.json({ success: true, data: row });
  } catch (err) {
    console.error(err);
    const msg = /unique/i.test(String(err?.message || '')) ? 'Vehicle type already exists' : 'Server Error';
    res.status(500).json({ success: false, message: msg });
  }
});

// DELETE /api/vehicle-types/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    const row = await VehicleType.findByPk(req.params.id);
    if (!row) return res.status(404).json({ success: false, message: 'Vehicle type not found' });
    await row.destroy();
    res.json({ success: true, message: 'Vehicle type deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;

