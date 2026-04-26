// Migration script to create stock management tables
const { sequelize } = require('../config/database');
const { DataTypes } = require('sequelize');

async function createStockTables() {
  try {
    console.log('Creating stock management tables...');

    // Create Suppliers table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS suppliers (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        contact_person VARCHAR(100),
        email VARCHAR(100),
        phone VARCHAR(20),
        address TEXT,
        city VARCHAR(50),
        country VARCHAR(50),
        tax_id VARCHAR(50),
        payment_terms VARCHAR(100),
        is_active BOOLEAN DEFAULT true,
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create Batches table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS batches (
        id SERIAL PRIMARY KEY,
        batch_number VARCHAR(50) NOT NULL UNIQUE,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
        manufacturing_date DATE,
        expiry_date DATE,
        quantity_received INTEGER NOT NULL DEFAULT 0,
        quantity_available INTEGER NOT NULL DEFAULT 0,
        cost_price DECIMAL(10,2),
        selling_price DECIMAL(10,2),
        location VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create GRNs table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS grns (
        id SERIAL PRIMARY KEY,
        grn_number VARCHAR(50) NOT NULL UNIQUE,
        supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
        purchase_order_id VARCHAR(50),
        received_date DATE NOT NULL DEFAULT CURRENT_DATE,
        total_items INTEGER NOT NULL DEFAULT 0,
        total_quantity INTEGER NOT NULL DEFAULT 0,
        total_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'received', 'partially_received', 'cancelled')),
        received_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        notes TEXT,
        invoice_number VARCHAR(50),
        delivery_note VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create GRN Items table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS grn_items (
        id SERIAL PRIMARY KEY,
        grn_id INTEGER NOT NULL REFERENCES grns(id) ON DELETE CASCADE,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        batch_number VARCHAR(50),
        quantity_ordered INTEGER NOT NULL,
        quantity_received INTEGER NOT NULL,
        unit_cost DECIMAL(10,2) NOT NULL,
        total_cost DECIMAL(12,2) NOT NULL,
        expiry_date DATE,
        manufacturing_date DATE,
        location VARCHAR(100),
        remarks TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create Stock Adjustments table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS stock_adjustments (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        batch_id INTEGER REFERENCES batches(id) ON DELETE SET NULL,
        adjustment_type VARCHAR(20) NOT NULL CHECK (adjustment_type IN ('addition', 'deduction', 'correction')),
        reason VARCHAR(20) NOT NULL CHECK (reason IN ('damage', 'theft', 'expiry', 'barcode_error', 'supplier_return', 'customer_return', 'physical_count', 'promotion', 'write_off', 'other')),
        quantity INTEGER NOT NULL,
        previous_quantity INTEGER NOT NULL,
        new_quantity INTEGER NOT NULL,
        unit_cost DECIMAL(10,2),
        total_value DECIMAL(12,2),
        adjusted_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        adjustment_date DATE NOT NULL DEFAULT CURRENT_DATE,
        reference_number VARCHAR(50),
        notes TEXT,
        is_approved BOOLEAN DEFAULT false,
        approved_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        approved_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create Returns table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS returns (
        id SERIAL PRIMARY KEY,
        return_number VARCHAR(50) NOT NULL UNIQUE,
        sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
        customer_id INTEGER,
        customer_name VARCHAR(100),
        return_type VARCHAR(20) NOT NULL CHECK (return_type IN ('customer_return', 'supplier_return')),
        return_date DATE NOT NULL DEFAULT CURRENT_DATE,
        total_items INTEGER NOT NULL DEFAULT 0,
        total_quantity INTEGER NOT NULL DEFAULT 0,
        refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
        refund_method VARCHAR(20) CHECK (refund_method IN ('cash', 'card', 'bank_transfer', 'store_credit')),
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'refunded', 'cancelled')),
        processed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        processed_at TIMESTAMP WITH TIME ZONE,
        reason TEXT,
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create Return Items table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS return_items (
        id SERIAL PRIMARY KEY,
        return_id INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        batch_id INTEGER REFERENCES batches(id) ON DELETE SET NULL,
        quantity INTEGER NOT NULL,
        unit_price DECIMAL(10,2) NOT NULL,
        total_price DECIMAL(12,2) NOT NULL,
        reason VARCHAR(20) CHECK (reason IN ('damaged', 'expired', 'wrong_item', 'quality_issue', 'customer_changed_mind', 'other')),
        condition VARCHAR(20) CHECK (condition IN ('good', 'damaged', 'defective')),
        restock BOOLEAN DEFAULT true,
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Add indexes for better performance
    await sequelize.query(`
      CREATE INDEX IF NOT EXISTS idx_batches_product_id ON batches(product_id);
      CREATE INDEX IF NOT EXISTS idx_batches_supplier_id ON batches(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_batches_expiry_date ON batches(expiry_date);
      CREATE INDEX IF NOT EXISTS idx_grns_supplier_id ON grns(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_grns_received_date ON grns(received_date);
      CREATE INDEX IF NOT EXISTS idx_grn_items_grn_id ON grn_items(grn_id);
      CREATE INDEX IF NOT EXISTS idx_grn_items_product_id ON grn_items(product_id);
      CREATE INDEX IF NOT EXISTS idx_stock_adjustments_product_id ON stock_adjustments(product_id);
      CREATE INDEX IF NOT EXISTS idx_stock_adjustments_adjustment_date ON stock_adjustments(adjustment_date);
      CREATE INDEX IF NOT EXISTS idx_returns_sale_id ON returns(sale_id);
      CREATE INDEX IF NOT EXISTS idx_returns_return_date ON returns(return_date);
      CREATE INDEX IF NOT EXISTS idx_return_items_return_id ON return_items(return_id);
      CREATE INDEX IF NOT EXISTS idx_return_items_product_id ON return_items(product_id);
    `);

    console.log('All stock management tables created successfully!');
    
  } catch (error) {
    console.error('Error creating tables:', error);
    throw error;
  }
}

// Run the migration
if (require.main === module) {
  createStockTables()
    .then(() => {
      console.log('Migration completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}

module.exports = { createStockTables };