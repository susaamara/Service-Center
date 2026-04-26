const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const auth = require('../middleware/auth');
const { Supplier } = require('../models');

// @route   GET api/suppliers
// @desc    Get all suppliers (never returns 400; use 500 on server errors only)
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { active } = req.query;
    const whereClause = {};
    if (active === 'true' || active === 'false') {
      whereClause.isActive = active === 'true';
    }

    let suppliers;
    try {
      suppliers = await Supplier.findAll({
        where: Object.keys(whereClause).length ? whereClause : undefined,
        order: [['name', 'ASC']]
      });
    } catch (dbErr) {
      // If filtered query fails (e.g. missing is_active column), fallback to all
      console.warn('Suppliers GET filter failed, returning all:', dbErr?.message || dbErr);
      suppliers = await Supplier.findAll({ order: [['name', 'ASC']] });
    }

    return res.json({
      success: true,
      count: suppliers.length,
      data: suppliers
    });
  } catch (error) {
    console.error('Suppliers GET error:', error.message);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/suppliers/:id
// @desc    Get supplier by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const supplier = await Supplier.findByPk(req.params.id);

    if (!supplier) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    res.json({
      success: true,
      data: supplier
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/suppliers
// @desc    Create a new supplier
// @access  Private
router.post('/', auth, [
  body('name').trim().isLength({ min: 1 }).withMessage('Supplier name is required'),
  body('email').optional({ checkFalsy: true }).isEmail().withMessage('Please include a valid email'),
  body('phone').optional({ checkFalsy: true }).trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const {
      name, contactPerson, email, phone, address, city, country,
      taxId, paymentTerms, notes
    } = req.body;

    // Check if supplier already exists
    const existingSupplier = await Supplier.findOne({ where: { name } });
    if (existingSupplier) {
      return res.status(400).json({ success: false, message: 'Supplier with this name already exists' });
    }

    const newSupplier = await Supplier.create({
      name: name.trim(),
      contactPerson: contactPerson ? contactPerson.trim() : null,
      email: email ? email.trim() : null,
      phone: phone ? phone.trim() : null,
      address: address ? address.trim() : null,
      city: city ? city.trim() : null,
      country: country ? country.trim() : null,
      taxId: taxId ? taxId.trim() : null,
      paymentTerms: paymentTerms ? paymentTerms.trim() : null,
      notes: notes ? notes.trim() : null
    });

    res.status(201).json({
      success: true,
      message: 'Supplier created successfully',
      data: newSupplier
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/suppliers/:id
// @desc    Update a supplier
// @access  Private
router.put('/:id', auth, [
  body('name').optional({ checkFalsy: true }).trim().isLength({ min: 1 }).withMessage('Supplier name must be at least 1 character'),
  body('email').optional({ checkFalsy: true }).isEmail().withMessage('Please include a valid email')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const supplier = await Supplier.findByPk(req.params.id);
    if (!supplier) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    const {
      name, contactPerson, email, phone, address, city, country,
      taxId, paymentTerms, isActive, notes
    } = req.body;

    // Check if name already exists (excluding current supplier)
    if (name) {
      const existingSupplier = await Supplier.findOne({ 
        where: { 
          name: name.trim(), 
          id: { [Op.ne]: req.params.id } 
        } 
      });
      if (existingSupplier) {
        return res.status(400).json({ success: false, message: 'Supplier with this name already exists' });
      }
    }

    const updatedFields = {};
    if (name !== undefined) updatedFields.name = name.trim();
    if (contactPerson !== undefined) updatedFields.contactPerson = contactPerson ? contactPerson.trim() : null;
    if (email !== undefined) updatedFields.email = email ? email.trim() : null;
    if (phone !== undefined) updatedFields.phone = phone ? phone.trim() : null;
    if (address !== undefined) updatedFields.address = address ? address.trim() : null;
    if (city !== undefined) updatedFields.city = city ? city.trim() : null;
    if (country !== undefined) updatedFields.country = country ? country.trim() : null;
    if (taxId !== undefined) updatedFields.taxId = taxId ? taxId.trim() : null;
    if (paymentTerms !== undefined) updatedFields.paymentTerms = paymentTerms ? paymentTerms.trim() : null;
    if (isActive !== undefined) updatedFields.isActive = isActive;
    if (notes !== undefined) updatedFields.notes = notes ? notes.trim() : null;

    await supplier.update(updatedFields);

    res.json({
      success: true,
      message: 'Supplier updated successfully',
      data: supplier
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   DELETE api/suppliers/:id
// @desc    Delete a supplier
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const supplier = await Supplier.findByPk(req.params.id);
    if (!supplier) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    // Check if supplier has associated GRNs
    const { GRN } = require('../models');
    const associatedGRNs = await GRN.count({ where: { supplierId: req.params.id } });
    
    if (associatedGRNs > 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot delete supplier with associated goods received notes' 
      });
    }

    await supplier.destroy();

    res.json({
      success: true,
      message: 'Supplier deleted successfully'
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;