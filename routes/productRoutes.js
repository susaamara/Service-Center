const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const multer = require('multer');
const path = require('path');
const auth = require('../middleware/auth');
const { Product, Category, Inventory, WarehouseStock, Unit, Warehouse, Batch } = require('../models');
const { createProductWithBarcode, createProductWithBarcodeAndPrint } = require('../utils/barcodeGenerator');

// Configure storage for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'product-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });

// Helper function to validate product existence
const validateProductExists = async (id) => {
  const product = await Product.findByPk(id);
  return product !== null;
};

// Suggested selling price: prefer batch (GRN) selling price when product has any batch with that price; else product default.
// First try batch with stock (quantityAvailable > 0); if none, use latest batch with sellingPrice so both prices can be shown.
const getSuggestedSellingPrice = async (productId, productSellingPrice) => {
  let batch = await Batch.findOne({
    where: { productId, quantityAvailable: { [Op.gt]: 0 } },
    order: [['createdAt', 'DESC']],
    attributes: ['sellingPrice'],
    raw: true
  });
  if (!batch || batch.sellingPrice == null) {
    batch = await Batch.findOne({
      where: { productId },
      order: [['createdAt', 'DESC']],
      attributes: ['sellingPrice'],
      raw: true
    });
  }
  const batchPrice = batch?.sellingPrice != null ? parseFloat(batch.sellingPrice) : NaN;
  if (!isNaN(batchPrice) && batchPrice > 0) return batchPrice;
  return productSellingPrice != null ? parseFloat(productSellingPrice) : 0;
};

const getSuggestedSellingPricesForProductIds = async (productIds) => {
  if (!productIds.length) return new Map();
  const map = new Map();
  const batchesWithStock = await Batch.findAll({
    where: { productId: { [Op.in]: productIds }, quantityAvailable: { [Op.gt]: 0 } },
    order: [['createdAt', 'DESC']],
    attributes: ['productId', 'sellingPrice'],
    raw: true
  });
  for (const b of batchesWithStock) {
    if (!map.has(b.productId)) {
      const p = parseFloat(b.sellingPrice);
      if (!isNaN(p) && p > 0) map.set(b.productId, p);
    }
  }
  const missing = productIds.filter(id => !map.has(id));
  if (missing.length > 0) {
    const anyBatches = await Batch.findAll({
      where: { productId: { [Op.in]: missing } },
      order: [['createdAt', 'DESC']],
      attributes: ['productId', 'sellingPrice'],
      raw: true
    });
    for (const b of anyBatches) {
      if (!map.has(b.productId)) {
        const p = parseFloat(b.sellingPrice);
        if (!isNaN(p) && p > 0) map.set(b.productId, p);
      }
    }
  }
  return map;
};

// @route   GET api/products
// @desc    Get all products with optional filters
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { category, search, minPrice, maxPrice, active, limit } = req.query;

    const whereClause = {};

    const categoryId = category != null && category !== '' ? parseInt(category, 10) : NaN;
    if (!isNaN(categoryId) && categoryId > 0) {
      whereClause.categoryId = categoryId;
    }

    if (search && String(search).trim()) {
      const searchTerm = `%${String(search).trim()}%`;
      const likeOp = Op.iLike || Op.like;
      whereClause[Op.or] = [
        { name: { [likeOp]: searchTerm } },
        { barcode: { [likeOp]: searchTerm } },
        { sku: { [likeOp]: searchTerm } }
      ];
    }

    const minP = minPrice != null && minPrice !== '' ? parseFloat(minPrice) : NaN;
    const maxP = maxPrice != null && maxPrice !== '' ? parseFloat(maxPrice) : NaN;
    if (!isNaN(minP) || !isNaN(maxP)) {
      whereClause.sellingPrice = {};
      if (!isNaN(minP)) whereClause.sellingPrice[Op.gte] = minP;
      if (!isNaN(maxP)) whereClause.sellingPrice[Op.lte] = maxP;
    }

    if (active === 'true' || active === 'false') {
      whereClause.isActive = active === 'true';
    }

    const limitNum = limit != null && limit !== '' ? parseInt(limit, 10) : NaN;
    const hasLimit = !isNaN(limitNum) && limitNum > 0;
    let whereOpt = Object.keys(whereClause).length ? whereClause : undefined;

    // Use minimal includes (Category + Inventory) to avoid 500 when units/warehouses tables are missing
    const minimalInclude = [
      { model: Category, as: 'category', attributes: ['id', 'name'], required: false },
      { model: Inventory, as: 'inventory', attributes: ['quantity'], required: false }
    ];

    let products;
    try {
      products = await Product.findAll({
        where: whereOpt,
        limit: hasLimit ? Math.min(limitNum, 500) : undefined,
        include: minimalInclude
      });
    } catch (findError) {
      console.error('Products GET findAll failed:', findError.message);
      // Retry without includes (e.g. missing inventory/category table)
      try {
        products = await Product.findAll({
          where: whereOpt,
          limit: hasLimit ? Math.min(limitNum, 500) : undefined
        });
      } catch (noIncludeError) {
        // Retry without isActive filter (e.g. old DB without is_active column)
        const { isActive: _active, ...whereWithoutActive } = whereClause;
        const fallbackWhere = Object.keys(whereWithoutActive).length ? whereWithoutActive : undefined;
        try {
          products = await Product.findAll({
            where: fallbackWhere,
            limit: hasLimit ? Math.min(limitNum, 500) : undefined
          });
          if (active === 'true') products = products.filter(p => p.get('isActive') !== false);
          if (active === 'false') products = products.filter(p => p.get('isActive') === false);
        } catch (noActiveError) {
          console.error('Products GET fallback failed:', noActiveError.message);
          throw findError;
        }
      }
    }
    const ids = products.map(p => p.id);
    let suggestedMap = new Map();
    try {
      suggestedMap = await getSuggestedSellingPricesForProductIds(ids);
    } catch (err) {
      console.error('Products GET suggested prices:', err.message || err);
    }
    products.forEach(p => {
      try {
        const suggested = suggestedMap.get(p.id);
        p.setDataValue('suggestedSellingPrice', suggested != null ? suggested : (parseFloat(p.sellingPrice) || 0));
        const productSelling = p.sellingPrice != null ? parseFloat(p.sellingPrice) : null;
        p.setDataValue('productSellingPrice', !isNaN(productSelling) ? productSelling : null);
      } catch (err) {
        const fallback = parseFloat(p.sellingPrice) || 0;
        p.setDataValue('suggestedSellingPrice', fallback);
        p.setDataValue('productSellingPrice', fallback);
      }
    });

    return res.json({
      success: true,
      count: products.length,
      data: products
    });
  } catch (error) {
    console.error('Products GET error:', error.message || error);
    console.error(error.stack);
    const message = process.env.NODE_ENV === 'development' ? (error.message || String(error)) : 'Server Error';
    return res.status(500).json({ success: false, message });
  }
});

// @route   GET api/products/top-selling
// @desc    Get top selling products
// @access  Private
router.get('/top-selling', auth, async (req, res) => {
  try {
    const { limit = 12 } = req.query; // Default to 12 products (F1-F12)
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 12, 1), 100);

    const baseOpts = {
      order: [['id', 'ASC']],
      limit: limitNum,
      attributes: ['id', 'name', 'sellingPrice', 'barcode', 'image']
    };
    const withInclude = [
      { model: Inventory, as: 'inventory', attributes: ['quantity'], required: false }
    ];

    let products;
    try {
      products = await Product.findAll({
        ...baseOpts,
        where: { isActive: true },
        include: withInclude
      });
    } catch (findError) {
      console.error('Top-selling findAll failed:', findError.message);
      try {
        products = await Product.findAll({ ...baseOpts, include: withInclude });
        products = products.filter(p => p.get('isActive') !== false);
      } catch (noWhereError) {
        try {
          products = await Product.findAll(baseOpts);
          products = (products || []).filter(p => p.get && p.get('isActive') !== false);
        } catch (finalError) {
          console.error('Top-selling fallback failed:', finalError.message);
          throw findError;
        }
      }
    }
    products = products || [];

    const ids = products.map(p => p.id);
    let suggestedMap = new Map();
    try {
      suggestedMap = await getSuggestedSellingPricesForProductIds(ids);
    } catch (err) {
      console.error('Top-selling suggested prices:', err.message || err);
    }
    products.forEach(p => {
      try {
        const suggested = suggestedMap.get(p.id);
        p.setDataValue('suggestedSellingPrice', suggested != null ? suggested : (parseFloat(p.sellingPrice) || 0));
        const productSelling = p.sellingPrice != null ? parseFloat(p.sellingPrice) : null;
        p.setDataValue('productSellingPrice', !isNaN(productSelling) ? productSelling : null);
      } catch (err) {
        const fallback = parseFloat(p.sellingPrice) || 0;
        p.setDataValue('suggestedSellingPrice', fallback);
        p.setDataValue('productSellingPrice', fallback);
      }
    });

    return res.json({
      success: true,
      data: products
    });
  } catch (error) {
    console.error('Top-selling GET error:', error.message || error);
    console.error(error.stack);
    const message = process.env.NODE_ENV === 'development' ? (error.message || String(error)) : 'Server Error';
    return res.status(500).json({ success: false, message });
  }
});

// @route   GET api/products/:id
// @desc    Get product by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: Warehouse,
          as: 'warehouse',
          attributes: ['id', 'name'],
          required: false
        },
        {
          model: Inventory,
          as: 'inventory',
          attributes: ['id', 'quantity']
        }
      ]
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const suggested = await getSuggestedSellingPrice(product.id, product.sellingPrice);
    product.setDataValue('suggestedSellingPrice', suggested);
    const productSelling = product.sellingPrice != null ? parseFloat(product.sellingPrice) : null;
    product.setDataValue('productSellingPrice', !isNaN(productSelling) ? productSelling : null);

    return res.json({
      success: true,
      data: product
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/products/lookup/:query
// @desc    Lookup product by barcode, SKU, or ID
// @access  Private
router.get('/lookup/:query', auth, async (req, res) => {
  try {
    const { query } = req.params;

    const whereConditions = [
      { barcode: query },
      { sku: { [Op.iLike]: query } } // Case insensitive for SKU
    ];

    // If query is numeric, it might be an ID
    if (!isNaN(query)) {
      whereConditions.push({ id: parseInt(query) });
    }

    const product = await Product.findOne({
      where: {
        [Op.or]: whereConditions,
        isActive: true
      },
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: Inventory,
          as: 'inventory',
          attributes: ['quantity']
        }
      ]
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const suggested = await getSuggestedSellingPrice(product.id, product.sellingPrice);
    product.setDataValue('suggestedSellingPrice', suggested);
    const productSelling = product.sellingPrice != null ? parseFloat(product.sellingPrice) : null;
    product.setDataValue('productSellingPrice', !isNaN(productSelling) ? productSelling : null);

    return res.json({
      success: true,
      data: product
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/products/barcode/:barcode
// @desc    Get product by barcode
// @access  Private
router.get('/barcode/:barcode', auth, async (req, res) => {
  try {
    const product = await Product.findOne({
      where: { barcode: req.params.barcode },
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: Inventory,
          as: 'inventory',
          attributes: ['quantity']
        }
      ]
    });

    if (product) {
      const suggested = await getSuggestedSellingPrice(product.id, product.sellingPrice);
      product.setDataValue('suggestedSellingPrice', suggested);
      // Always send product's default price so UI can show "Suggested (GRN) vs Product price"
      const productSelling = product.sellingPrice != null ? parseFloat(product.sellingPrice) : null;
      product.setDataValue('productSellingPrice', !isNaN(productSelling) ? productSelling : null);
    }

    return res.json({
      success: true,
      data: product || null,
      message: product ? undefined : 'Product not found'
    });
  } catch (error) {
    console.error('Products barcode GET error:', error.message || error);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/products
// @desc    Create a new product
// @access  Private (Manager/Admin only)
router.post('/', auth, [
  body('name').trim().isLength({ min: 1 }).withMessage('Product name is required'),
  body('sellingPrice').isFloat({ min: 0 }).withMessage('Selling price must be a positive number'),
  body('barcode').optional({ nullable: true }).trim().custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    return value.length >= 1;
  }).withMessage('Barcode must be at least 1 character'),
  body('categoryId').optional({ nullable: true }).custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    const num = parseInt(value);
    return !isNaN(num) && num > 0;
  }).withMessage('Category ID must be a positive integer'),
  body('costPrice').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Cost price must be a positive number'),
  body('taxRate').optional({ nullable: true }).isFloat({ min: 0, max: 100 }).withMessage('Tax rate must be between 0 and 100'),
  body('discountPercentage').optional({ nullable: true }).isFloat({ min: 0, max: 100 }).withMessage('Discount percentage must be between 0 and 100'),
  body('discountFixedPrice').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Discount fixed price must be a positive number'),
  body('unit').optional({ nullable: true }).isString().isLength({ min: 1, max: 20 }).withMessage('Unit must be a string'),
  body('baseUnitId').optional({ nullable: true }).isInt({ min: 1 }).withMessage('Base unit ID must be a positive integer'),
  body('minStockLevel').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Minimum stock level must be a non-negative integer'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('Validation errors:', errors.array());
      return res.status(400).json({ 
        success: false, 
        message: 'Validation error',
        errors: errors.array() 
      });
    }

    const {
      name,
      barcode,
      sku,
      categoryId,
      description,
      costPrice,
      sellingPrice,
      taxRate,
      discountPercentage,
      discountFixedPrice,
      unit,
      baseUnitId,
      minStockLevel,
      isActive,
      image
    } = req.body;

    // Check if barcode already exists
    if (barcode) {
      const existingProduct = await Product.findOne({ where: { barcode } });
      if (existingProduct) {
        const status = existingProduct.isActive ? 'Active' : 'Inactive';
        return res.status(400).json({
          success: false,
          message: `Product with this barcode already exists (Product: ${existingProduct.name}, Status: ${status})`
        });
      }
    }

    // If SKU is empty, use product name
    const finalSku = (sku && String(sku).trim()) ? String(sku).trim() : (name ? name.trim() : null);

    // Check if SKU already exists
    if (finalSku) {
      const existingProduct = await Product.findOne({ where: { sku: finalSku } });
      if (existingProduct) {
        const status = existingProduct.isActive ? 'Active' : 'Inactive';
        return res.status(400).json({
          success: false,
          message: `Product with this SKU already exists (Product: ${existingProduct.name}, Status: ${status})`
        });
      }
    }

    // Create new product
    const newProduct = await Product.create({
      name: name.trim(),
      barcode: barcode ? barcode.trim() : null,
      sku: finalSku,
      categoryId: categoryId || null,
      description: description ? description.trim() : '',
      costPrice: costPrice ? parseFloat(costPrice) : null,
      sellingPrice: parseFloat(sellingPrice),
      taxRate: taxRate ? parseFloat(taxRate) : 0,
      discountPercentage: discountPercentage ? parseFloat(discountPercentage) : 0,
      discountFixedPrice: discountFixedPrice ? parseFloat(discountFixedPrice) : null,
      unit: unit || 'pcs',
      baseUnitId: baseUnitId || null,
      minStockLevel: minStockLevel ? parseInt(minStockLevel) : 0,
      isActive: isActive !== undefined ? isActive : true,
      image: image || null
    });

    // Create inventory record for the new product
    const quantity = req.body.quantity ? parseInt(req.body.quantity) : 0;
    // Check if req.user exists and has an id
    if (!req.user || !req.user.id) {
      console.error('User not found in request');
      return res.status(500).json({ success: false, message: 'User authentication error' });
    }
    await Inventory.create({
      productId: newProduct.id,
      quantity: quantity,
      updatedById: req.user.id
    });

    // Reload the product with inventory data
    const productWithInventory = await Product.findByPk(newProduct.id, {
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: Inventory,
          as: 'inventory',
          attributes: ['quantity']
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: productWithInventory
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/products/:id
// @desc    Update a product
// @access  Private (Manager/Admin only)
router.put('/:id', auth, [
  body('name').optional().trim().isLength({ min: 1 }).withMessage('Product name must be at least 1 character'),
  body('sellingPrice').optional().isFloat({ min: 0 }).withMessage('Selling price must be a positive number'),
  body('barcode').optional().trim().isLength({ min: 1 }).withMessage('Barcode must be at least 1 character'),
  body('categoryId').optional().isInt({ min: 1 }).withMessage('Category ID must be a positive integer'),
  body('costPrice').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Cost price must be a positive number'),
  body('taxRate').optional({ nullable: true }).isFloat({ min: 0, max: 100 }).withMessage('Tax rate must be between 0 and 100'),
  body('discountPercentage').optional({ nullable: true }).isFloat({ min: 0, max: 100 }).withMessage('Discount percentage must be between 0 and 100'),
  body('discountFixedPrice').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Discount fixed price must be a positive number'),
  body('unit').optional({ nullable: true }).isString().isLength({ min: 1, max: 20 }).withMessage('Unit must be a string'),
  body('baseUnitId').optional({ nullable: true }).isInt({ min: 1 }).withMessage('Base unit ID must be a positive integer'),
  body('minStockLevel').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Minimum stock level must be a non-negative integer'),
  body('warehouseId').optional({ nullable: true }).custom((v) => v == null || v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1)).withMessage('Warehouse ID must be null or a positive integer'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('Product Update Validation Errors:', errors.array());
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const productId = parseInt(req.params.id);
    const product = await Product.findByPk(productId, {
      include: [
        {
          model: Inventory,
          as: 'inventory',
          attributes: ['id', 'quantity']
        }
      ]
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const {
      name,
      barcode,
      sku,
      categoryId,
      description,
      costPrice,
      sellingPrice,
      taxRate,
      discountPercentage,
      discountFixedPrice,
      unit,
      baseUnitId,
      minStockLevel,
      isActive,
      image,
      warehouseId
    } = req.body;

    // Check if barcode already exists (excluding current product)
    if (barcode) {
      const existingProduct = await Product.findOne({ where: { barcode, id: { [Op.ne]: productId } } });
      if (existingProduct) {
        const status = existingProduct.isActive ? 'Active' : 'Inactive';
        return res.status(400).json({
          success: false,
          message: `Product with this barcode already exists (Product: ${existingProduct.name}, Status: ${status})`
        });
      }
    }

    // Check if SKU already exists (excluding current product)
    if (sku) {
      const existingProduct = await Product.findOne({ where: { sku, id: { [Op.ne]: productId } } });
      if (existingProduct) {
        const status = existingProduct.isActive ? 'Active' : 'Inactive';
        return res.status(400).json({
          success: false,
          message: `Product with this SKU already exists (Product: ${existingProduct.name}, Status: ${status})`
        });
      }
    }

    const updatedFields = {};
    if (name !== undefined) updatedFields.name = name.trim();
    if (barcode !== undefined) updatedFields.barcode = barcode.trim();
    if (sku !== undefined) updatedFields.sku = sku.trim();
    if (categoryId !== undefined) updatedFields.categoryId = categoryId;
    if (description !== undefined) updatedFields.description = description.trim();
    if (costPrice !== undefined) updatedFields.costPrice = costPrice === null ? null : parseFloat(costPrice);
    if (sellingPrice !== undefined) updatedFields.sellingPrice = parseFloat(sellingPrice);
    if (taxRate !== undefined) updatedFields.taxRate = parseFloat(taxRate);
    if (discountPercentage !== undefined) updatedFields.discountPercentage = parseFloat(discountPercentage);
    if (discountFixedPrice !== undefined) updatedFields.discountFixedPrice = discountFixedPrice === null ? null : parseFloat(discountFixedPrice);
    if (unit !== undefined) updatedFields.unit = unit;
    if (baseUnitId !== undefined) updatedFields.baseUnitId = baseUnitId || null;
    if (minStockLevel !== undefined) updatedFields.minStockLevel = parseInt(minStockLevel);
    if (isActive !== undefined) updatedFields.isActive = isActive;
    if (image !== undefined) updatedFields.image = image;
    if (warehouseId !== undefined) updatedFields.warehouseId = (warehouseId != null && warehouseId !== '' && !isNaN(parseInt(warehouseId)) && parseInt(warehouseId) > 0) ? parseInt(warehouseId) : null;

    await product.update(updatedFields);

    // Reload the product with inventory and warehouse
    const productWithInventory = await Product.findByPk(productId, {
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: Warehouse,
          as: 'warehouse',
          attributes: ['id', 'name'],
          required: false
        },
        {
          model: Unit,
          as: 'baseUnit',
          attributes: ['id', 'unitName', 'shortName'],
          required: false
        },
        {
          model: Inventory,
          as: 'inventory',
          attributes: ['quantity']
        }
      ]
    });

    res.json({
      success: true,
      message: 'Product updated successfully',
      data: productWithInventory
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/products/upload-image
// @desc    Upload product image
// @access  Private
router.post('/upload-image', auth, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image uploaded' });
    }

    res.json({
      success: true,
      url: `/uploads/${req.file.filename}`
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   DELETE api/products/:id
// @desc    Delete a product
// @access  Private (Manager/Admin only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const productId = parseInt(req.params.id);
    const product = await Product.findByPk(productId);

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Hard delete - actually remove from database
    await product.destroy();

    res.json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/products/create-with-barcode
// @desc    Create a new product with auto-generated barcode
// @access  Private (Manager/Admin only)
router.post('/create-with-barcode', auth, [
  body('name').trim().isLength({ min: 1 }).withMessage('Product name is required'),
  body('sellingPrice').isFloat({ min: 0 }).withMessage('Selling price must be a positive number'),
  body('categoryId').optional({ nullable: true }).custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    const num = parseInt(value);
    return !isNaN(num) && num > 0;
  }).withMessage('Category ID must be a positive integer'),
  body('barcode').optional({ nullable: true }).trim().custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    return value.length >= 1;
  }).withMessage('Barcode must be at least 1 character'),
  body('sku').optional({ nullable: true }).custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    return value.trim().length >= 1;
  }).withMessage('SKU must be at least 1 character'),
  body('quantity').optional().isInt({ min: 0 }).withMessage('Quantity must be a non-negative integer'),
  body('warehouseId').optional({ nullable: true }).isInt({ min: 1 }).withMessage('Warehouse ID must be a positive integer'),
  body('costPrice').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Cost price must be a non-negative number'),
  body('minStockLevel').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Min stock level must be a non-negative integer'),
  body('discountPercentage').optional({ nullable: true }).isFloat({ min: 0, max: 100 }).withMessage('Discount percentage must be 0-100'),
  body('discountFixedPrice').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Discount fixed price must be non-negative'),
  body('wage').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Wage must be a non-negative number')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('Validation errors:', errors.array());
      return res.status(400).json({ 
        success: false, 
        message: 'Validation error',
        errors: errors.array() 
      });
    }

    // Extract only quantity from req.body; pass warehouseId and categoryId to createProductWithBarcode
    const { quantity, ...productDataWithoutQuantity } = req.body;

    const result = await createProductWithBarcode(productDataWithoutQuantity);

    const qty = parseInt(quantity) || 0;
    const parsedWarehouseId = (req.body.warehouseId != null && req.body.warehouseId !== '') && !isNaN(parseInt(req.body.warehouseId)) ? parseInt(req.body.warehouseId) : null;
    if (result.success && qty > 0) {
      if (parsedWarehouseId) {
        // Map initial stock to specified warehouse
        await WarehouseStock.findOrCreate({
          where: { warehouseId: parsedWarehouseId, productId: result.data.id, batchId: null },
          defaults: { quantity: qty }
        }).then(([stock, created]) => {
          if (!created) {
            return stock.update({ quantity: stock.quantity + qty });
          }
        });
      }
      // Also create/update legacy inventory record
      await Inventory.create({
        productId: result.data.id,
        quantity: qty,
        updatedById: req.user.id
      });
      
      // Reload product to include inventory data
      const productWithInventory = await Product.findByPk(result.data.id, {
        include: [
          {
            model: Category,
            as: 'category',
            attributes: ['id', 'name']
          },
          {
            model: Inventory,
            as: 'inventory',
            attributes: ['quantity']
          }
        ]
      });
      
      result.data = productWithInventory.toJSON();
    }

    if (result.success) {
      res.status(201).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/products/create-with-barcode-and-print
// @desc    Create a new product with auto-generated barcode and print label
// @access  Private (Manager/Admin only)
router.post('/create-with-barcode-and-print', auth, [
  body('name').trim().isLength({ min: 1 }).withMessage('Product name is required'),
  body('sellingPrice').isFloat({ min: 0 }).withMessage('Selling price must be a positive number'),
  body('categoryId').optional({ nullable: true }).custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    const num = parseInt(value);
    return !isNaN(num) && num > 0;
  }).withMessage('Category ID must be a positive integer'),
  body('barcode').optional({ nullable: true }).trim().custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    return value.length >= 1;
  }).withMessage('Barcode must be at least 1 character'),
  body('sku').optional({ nullable: true }).custom((value) => {
    if (value === undefined || value === null || value === '') {
      return true; // Allow empty/null values
    }
    return value.trim().length >= 1;
  }).withMessage('SKU must be at least 1 character'),
  body('quantity').optional().isInt({ min: 0 }).withMessage('Quantity must be a non-negative integer')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('Validation errors:', errors.array());
      return res.status(400).json({ 
        success: false, 
        message: 'Validation error',
        errors: errors.array() 
      });
    }

    // Extract quantity from req.body to handle separately
    const { quantity, ...productDataWithoutQuantity } = req.body;
    
    const result = await createProductWithBarcodeAndPrint(productDataWithoutQuantity);

    if (result.success && quantity !== undefined) {
      // Create inventory record for the new product
      await Inventory.create({
        productId: result.data.id,
        quantity: parseInt(quantity) || 0,
        updatedById: req.user.id
      });
      
      // Reload product to include inventory data
      const productWithInventory = await Product.findByPk(result.data.id, {
        include: [
          {
            model: Category,
            as: 'category',
            attributes: ['id', 'name']
          },
          {
            model: Inventory,
            as: 'inventory',
            attributes: ['quantity']
          }
        ]
      });
      
      result.data = productWithInventory.toJSON();
    }

    if (result.success) {
      res.status(201).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/products/test-barcode
// @desc    Test endpoint for barcode generation functionality
// @access  Private
router.get('/test-barcode', auth, async (req, res) => {
  try {
    // Return information about the barcode generation capability
    res.json({
      success: true,
      data: {
        functionality: 'Barcode generation with automatic printing',
        features: [
          'Auto-generates unique 12-digit numeric barcodes',
          'Creates HTML-based barcode labels with product info',
          'Integrates with database to store product and barcode info',
          'Supports thermal printer integration',
          'Generates unique SKUs if not provided',
          'Validates barcode uniqueness in database'
        ],
        endpoints: [
          'POST /api/products/create-with-barcode',
          'POST /api/products/create-with-barcode-and-print'
        ]
      }
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/products/print-barcode/:id
// @desc    Print barcode label for a specific product
// @access  Private
router.post('/print-barcode/:id', auth, async (req, res) => {
  try {
    const productId = parseInt(req.params.id);

    // Get product from database
    const product = await Product.findByPk(productId);

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    if (!product.barcode) {
      return res.status(400).json({ success: false, message: 'Product does not have a barcode' });
    }

    // Get name and price from request body, fallback to product data if not provided
    const { name, price } = req.body;
    const productName = name || product.name;
    const productPrice = price || product.sellingPrice;

    // Use the existing printBarcodeLabel function
    const { printBarcodeLabel } = require('../utils/thermalPrinter');

    // Generate barcode label and print it
    const success = await printBarcodeLabel(
      product.barcodeImagePath || `/uploads/barcode-${Date.now()}-${product.barcode}.html`,
      productName,
      productPrice
    );

    if (success) {
      res.json({
        success: true,
        message: 'Barcode printed successfully'
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Failed to print barcode'
      });
    }
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;