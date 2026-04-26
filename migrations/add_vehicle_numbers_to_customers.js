const { sequelize } = require('../config/database');
const { QueryTypes } = require('sequelize');

/**
 * Migration: Add vehicle_numbers column to customers
 * - customers.vehicle_numbers TEXT NULL
 */

async function up() {
  try {
    console.log('Starting migration: Add vehicle_numbers to customers...');

    const [cols] = await sequelize.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'customers'
      AND column_name IN ('vehicle_numbers')
    `, { type: QueryTypes.SELECT });
    const existing = (cols || []).map(c => c.column_name);

    if (!existing.includes('vehicle_numbers')) {
      await sequelize.query(`ALTER TABLE customers ADD COLUMN vehicle_numbers TEXT DEFAULT NULL`);
      console.log('✓ Added vehicle_numbers');
    } else {
      console.log('⚠️  Column vehicle_numbers already exists');
    }
  } catch (err) {
    console.error('Migration failed:', err);
    throw err;
  }
}

async function down() {
  try {
    console.log('Reverting migration: Remove vehicle_numbers from customers...');
    const [cols] = await sequelize.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'customers'
      AND column_name IN ('vehicle_numbers')
    `, { type: QueryTypes.SELECT });
    const existing = (cols || []).map(c => c.column_name);
    if (existing.includes('vehicle_numbers')) {
      await sequelize.query(`ALTER TABLE customers DROP COLUMN vehicle_numbers`);
      console.log('✓ Dropped vehicle_numbers');
    }
  } catch (err) {
    console.error('Down migration failed:', err);
    throw err;
  }
}

module.exports = { up, down };

