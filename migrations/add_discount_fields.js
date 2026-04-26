const { sequelize } = require('../config/database');
const { QueryTypes } = require('sequelize');

/**
 * Migration: Add discount fields to products table
 * Adds discount_percentage and discount_fixed_price columns
 */

async function up() {
    try {
        console.log('Starting migration: Adding discount fields to products table...');

        // Check if columns already exist
        const [columns] = await sequelize.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'products' 
      AND column_name IN ('discount_percentage', 'discount_fixed_price')
    `, { type: QueryTypes.SELECT });

        if (columns && columns.length > 0) {
            console.log('⚠️  Discount columns already exist. Skipping migration.');
            return;
        }

        // Add discount_percentage column
        await sequelize.query(`
      ALTER TABLE products 
      ADD COLUMN discount_percentage DECIMAL(5, 2) DEFAULT 0.00 
      CHECK (discount_percentage >= 0 AND discount_percentage <= 100)
    `);
        console.log('✓ Added discount_percentage column');

        // Add discount_fixed_price column
        await sequelize.query(`
      ALTER TABLE products 
      ADD COLUMN discount_fixed_price DECIMAL(10, 2) DEFAULT NULL 
      CHECK (discount_fixed_price IS NULL OR discount_fixed_price >= 0)
    `);
        console.log('✓ Added discount_fixed_price column');

        console.log('✅ Migration completed successfully!');
    } catch (error) {
        console.error('❌ Migration failed:', error.message);
        throw error;
    }
}

async function down() {
    try {
        console.log('Rolling back migration: Removing discount fields from products table...');

        await sequelize.query(`
      ALTER TABLE products 
      DROP COLUMN IF EXISTS discount_percentage,
      DROP COLUMN IF EXISTS discount_fixed_price
    `);

        console.log('✅ Rollback completed successfully!');
    } catch (error) {
        console.error('❌ Rollback failed:', error.message);
        throw error;
    }
}

// Run migration if called directly
if (require.main === module) {
    up()
        .then(() => {
            console.log('Migration script finished.');
            process.exit(0);
        })
        .catch((error) => {
            console.error('Migration script failed:', error);
            process.exit(1);
        });
}

module.exports = { up, down };
