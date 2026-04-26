const { sequelize } = require('../config/database');

/**
 * Migration: Create vehicle_types table
 */

async function up() {
  try {
    console.log('Starting migration: Create vehicle_types...');
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS vehicle_types (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        icon VARCHAR(20) DEFAULT NULL,
        default_service_km INTEGER DEFAULT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    console.log('✓ vehicle_types ready');
  } catch (err) {
    console.error('Migration failed:', err);
    throw err;
  }
}

async function down() {
  try {
    console.log('Reverting migration: Drop vehicle_types...');
    await sequelize.query(`DROP TABLE IF EXISTS vehicle_types`);
    console.log('✓ vehicle_types dropped');
  } catch (err) {
    console.error('Down migration failed:', err);
    throw err;
  }
}

module.exports = { up, down };

