const { sequelize } = require('../config/database');

/**
 * Migration: Add next_service_months to vehicle_types table
 */

async function up() {
  try {
    console.log('Starting migration: Add next_service_months to vehicle_types...');
    await sequelize.query(`
      ALTER TABLE vehicle_types
      ADD COLUMN IF NOT EXISTS next_service_months INTEGER DEFAULT NULL
    `);
    console.log('✓ next_service_months added');
  } catch (err) {
    console.error('Migration failed:', err);
    throw err;
  }
}

async function down() {
  try {
    console.log('Reverting migration: Drop next_service_months from vehicle_types...');
    await sequelize.query(`
      ALTER TABLE vehicle_types
      DROP COLUMN IF EXISTS next_service_months
    `);
    console.log('✓ next_service_months dropped');
  } catch (err) {
    console.error('Down migration failed:', err);
    throw err;
  }
}

module.exports = { up, down };

