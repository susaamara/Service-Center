const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const auth = require('../middleware/auth');
const { Category, Product } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');

// @route   GET api/categories
// @desc    Get all categories
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { search } = req.query;
    const whereClause = {};

    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { description: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const categories = await Category.findAll({
      where: whereClause,
      order: [['name', 'ASC']]
    });

    res.json({
      success: true,
      count: categories.length,
      data: categories
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/categories/:id
// @desc    Get category by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const category = await Category.findByPk(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    res.json({
      success: true,
      data: category
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/categories
// @desc    Create a new category
// @access  Private (Manager/Admin only)
router.post('/', auth, [
  body('name').trim().isLength({ min: 1 }).withMessage('Category name is required'),
  body('description').optional().trim(),
  body('parentId').optional().custom((value) => {
    if (value && isNaN(parseInt(value))) {
      throw new Error('Parent ID must be a valid number');
    }
    return true;
  })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, description, parentId } = req.body;

    // Check if category already exists under the same parent (duplicate name in same scope)
    const validParentIdForCheck = parentId && !isNaN(parseInt(parentId)) ? parseInt(parentId) : null;
    const whereClause = {
      [Op.and]: [
        sequelize.where(sequelize.fn('lower', sequelize.col('name')), sequelize.fn('lower', name.trim())),
        validParentIdForCheck == null ? { parentId: null } : { parentId: validParentIdForCheck }
      ]
    };
    const existingCategory = await Category.findOne({ where: whereClause });

    if (existingCategory) {
      return res.status(400).json({ success: false, message: 'Category with this name already exists under the same parent.' });
    }

    // Verify parent category exists if parentId is provided
    let validParentId = null;
    if (parentId) {
      const parentCategory = await Category.findByPk(parentId);
      if (!parentCategory) {
        return res.status(400).json({ success: false, message: 'Parent category not found' });
      }
      validParentId = parseInt(parentId);
    }

    const newCategory = await Category.create({
      name: name.trim(),
      description: description ? description.trim() : '',
      parentId: validParentId
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: newCategory
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/categories/:id
// @desc    Update a category
// @access  Private (Manager/Admin only)
router.put('/:id', auth, [
  body('name').optional().trim().isLength({ min: 1 }).withMessage('Category name must be at least 1 character'),
  body('description').optional().trim(),
  body('parentId').optional().custom((value) => {
    if (value && isNaN(parseInt(value))) {
      throw new Error('Parent ID must be a valid number');
    }
    return true;
  })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const category = await Category.findByPk(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    const { name, description, parentId } = req.body;

    if (name) {
      const existingCategory = await Category.findOne({
        where: {
          name: { [Op.iLike]: name.trim() },
          id: { [Op.ne]: req.params.id }
        }
      });
      if (existingCategory) {
        return res.status(400).json({ success: false, message: 'Category with this name already exists' });
      }
    }

    // Verify parent category exists if parentId is provided and check for circular dependency
    let validParentId = category.parentId; // Default to existing parentId
    
    if (parentId !== undefined) {
      if (parentId === null || parentId === '') {
        validParentId = null;
      } else {
        const pid = parseInt(parentId);
        if (pid === category.id) {
          return res.status(400).json({ success: false, message: 'Category cannot be its own parent' });
        }
        
        const parentCategory = await Category.findByPk(pid);
        if (!parentCategory) {
          return res.status(400).json({ success: false, message: 'Parent category not found' });
        }
        validParentId = pid;
      }
    }

    await category.update({
      name: name ? name.trim() : category.name,
      description: description !== undefined ? description.trim() : category.description,
      parentId: validParentId
    });

    res.json({
      success: true,
      message: 'Category updated successfully',
      data: category
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   DELETE api/categories/:id
// @desc    Delete a category
// @access  Private (Manager/Admin only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const category = await Category.findByPk(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    // Check if any products are associated with this category
    const productCount = await Product.count({ where: { categoryId: req.params.id } });
    if (productCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete category with associated products. Reassign the products first.'
      });
    }

    await category.destroy();

    res.json({
      success: true,
      message: 'Category deleted successfully'
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;
