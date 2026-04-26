const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const auth = require('../middleware/auth');
const { Customer } = require('../models');

// GET /api/customers/names?q= – names for suggestions (Settings > Customers); must be before /:id
router.get('/names', auth, async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const where = q ? { name: { [Op.iLike]: `%${q}%` } } : {};
    const customers = await Customer.findAll({
      attributes: ['name', 'phone', 'email', 'address', 'vehicleNumbers'],
      where,
      order: [['name', 'ASC']],
      limit: 50
    });
    const data = customers.map((c) => ({
      name: c.name,
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      vehicleNumbers: c.vehicleNumbers || ''
    }));
    res.json({ success: true, data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/customers/by-phone?phone= – lookup by phone (POS auto-fill); must be before /:id
router.get('/by-phone', auth, async (req, res) => {
  try {
    const phone = String(req.query.phone || '').trim();
    if (!phone) return res.json({ success: true, data: null });
    const customer = await Customer.findOne({ where: { phone } });
    if (!customer) return res.json({ success: true, data: null });
    res.json({
      success: true,
      data: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone || '',
        email: customer.email || '',
        address: customer.address || '',
        vehicleNumbers: customer.vehicleNumbers || ''
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/customers/phone-suggestions?q= – phone suggestions for POS; must be before /:id
router.get('/phone-suggestions', auth, async (req, res) => {
  try {
    const qRaw = String(req.query.q || '').trim();
    const q = qRaw.replace(/\D/g, '');
    if (!q) return res.json({ success: true, data: [] });
    const where = { phone: { [Op.iLike]: `%${q}%` } };
    const customers = await Customer.findAll({
      attributes: ['id', 'name', 'phone'],
      where,
      order: [['phone', 'ASC']],
      limit: 20
    });
    res.json({
      success: true,
      data: customers
        .map((c) => ({ id: c.id, name: c.name, phone: c.phone || '' }))
        .filter((c) => c.phone)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/customers – list all
router.get('/', auth, async (req, res) => {
  try {
    const customers = await Customer.findAll({
      order: [['name', 'ASC']]
    });
    res.json({ success: true, data: customers });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// GET /api/customers/:id
router.get('/:id', auth, async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
    res.json({ success: true, data: customer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// POST /api/customers – create
router.post('/', auth, async (req, res) => {
  try {
    const { name, phone, email, address, vehicleNumbers } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Customer name is required' });
    }
    const customer = await Customer.create({
      name: String(name).trim(),
      phone: phone ? String(phone).trim() : null,
      email: email ? String(email).trim() : null,
      address: address ? String(address).trim() : null,
      vehicleNumbers: vehicleNumbers ? String(vehicleNumbers).trim() : null
    });
    res.status(201).json({ success: true, data: customer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// PUT /api/customers/:id – update
router.put('/:id', auth, async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
    const { name, phone, email, address, vehicleNumbers } = req.body;
    if (name !== undefined) customer.name = String(name).trim() || customer.name;
    if (phone !== undefined) customer.phone = phone ? String(phone).trim() : null;
    if (email !== undefined) customer.email = email ? String(email).trim() : null;
    if (address !== undefined) customer.address = address ? String(address).trim() : null;
    if (vehicleNumbers !== undefined) customer.vehicleNumbers = vehicleNumbers ? String(vehicleNumbers).trim() : null;
    await customer.save();
    res.json({ success: true, data: customer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// DELETE /api/customers/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
    await customer.destroy();
    res.json({ success: true, message: 'Customer deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;
