/**
 * Test script: verify that products created with warehouseId and categoryId
 * are saved and returned with warehouse and category when fetching.
 * Run: node scripts/test-bulk-product-warehouse-category.js
 */
require('dotenv').config();
const { sequelize } = require('../config/database');
const { Product, Category, Warehouse, Inventory, defineAssociations } = require('../models');

async function run() {
  console.log('Testing bulk product warehouse/category flow...\n');

  try {
    defineAssociations();

    // Ensure warehouse_id column exists on products (add if missing)
    const [results] = await sequelize.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'products' AND column_name = 'warehouse_id';
    `);
    if (!results || results.length === 0) {
      console.log('Adding warehouse_id column to products table...');
      await sequelize.query(`
        ALTER TABLE products
        ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL ON UPDATE CASCADE;
      `);
      console.log('Column warehouse_id added.\n');
    } else {
      console.log('products.warehouse_id column exists.\n');
    }

    // Get or create test category and warehouse
    let category = await Category.findOne();
    if (!category) {
      category = await Category.create({ name: 'Test Category' });
      console.log('Created test category:', category.name);
    } else {
      console.log('Using category:', category.name, '(id:', category.id + ')');
    }

    let warehouse = await Warehouse.findOne();
    if (!warehouse) {
      warehouse = await Warehouse.create({ name: 'Test Warehouse' });
      console.log('Created test warehouse:', warehouse.name);
    } else {
      console.log('Using warehouse:', warehouse.name, '(id:', warehouse.id + ')');
    }

    // Create a product with categoryId and warehouseId (same as bulk add)
    const testProduct = await Product.create({
      name: 'Test Bulk Product ' + Date.now(),
      barcode: 'TEST' + Date.now().toString().slice(-8),
      sku: 'SKU-TEST-' + Date.now(),
      sellingPrice: 100,
      categoryId: category.id,
      warehouseId: warehouse.id
    }).catch((e) => {
      if (e.name === 'SequelizeDatabaseError' && e.message && e.message.includes('warehouse_id')) {
        throw new Error('products.warehouse_id column missing. Run migration or the ALTER above.');
      }
      throw e;
    });
    const productId = testProduct.id;
    console.log('Created product id:', productId, 'with categoryId:', category.id, 'warehouseId:', warehouse.id);

    // Fetch product with includes (same as GET /products)
    const { Category: Cat, Warehouse: Wh } = require('../models');
    const fetched = await Product.findByPk(productId, {
      include: [
        { model: Cat, as: 'category', attributes: ['id', 'name'] },
        { model: Wh, as: 'warehouse', attributes: ['id', 'name'], required: false }
      ]
    });

    const json = fetched ? fetched.toJSON() : null;
    const hasCategory = !!(json && json.category);
    const hasWarehouse = !!(json && json.warehouse);

    console.log('\n--- Result ---');
    console.log('Product name:', json?.name);
    console.log('Category:', hasCategory ? json.category.name : 'MISSING');
    console.log('Warehouse:', hasWarehouse ? json.warehouse.name : 'MISSING');

    if (hasCategory && hasWarehouse) {
      console.log('\nOK: Warehouse and category are saved and returned.');
    } else {
      console.log('\nFAIL: Warehouse or category not returned. Check associations and GET /products include.');
    }

    // Cleanup test product
    await Product.destroy({ where: { id: productId } });
    console.log('\nTest product deleted.');
  } catch (err) {
    console.error('Error:', err.message || err);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

run();
