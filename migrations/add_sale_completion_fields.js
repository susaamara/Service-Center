const { sequelize } = require('../config/database');
const { QueryTypes } = require('sequelize');

/**
 * Migration: Add completion fields to sales for Cheque/Credit pending flow
 * - payment_method enum: add 'cheque', 'credit'
 * - completed_at, cheque_number, completion_comment columns
 */

async function up() {
  try {
    console.log('Starting migration: Sale completion fields and payment methods...');

    const dialect = sequelize.getDialect();
    if (dialect === 'postgres') {
      // Get the enum type name used by Sequelize for sales.paymentMethod (usually "enum_sales_payment_method")
      const [enums] = await sequelize.query(`
        SELECT t.typname FROM pg_type t
        JOIN pg_enum e ON t.oid = e.enumtypid
        JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public' AND t.typname LIKE '%payment%'
        LIMIT 1
      `, { type: QueryTypes.SELECT });
      const enumName = (enums && enums[0] && enums[0].typname) || 'enum_sales_payment_method';
      try {
        await sequelize.query(`ALTER TYPE "${enumName}" ADD VALUE 'cheque'`);
        console.log('✓ Added enum value cheque');
      } catch (e) {
        if (!/already exists/.test(e.message)) throw e;
        console.log('⚠️  Enum value cheque already exists');
      }
      try {
        await sequelize.query(`ALTER TYPE "${enumName}" ADD VALUE 'credit'`);
        console.log('✓ Added enum value credit');
      } catch (e) {
        if (!/already exists/.test(e.message)) throw e;
        console.log('⚠️  Enum value credit already exists');
      }
    }

    // Add new columns to sales (safe if columns already exist)
    const [cols] = await sequelize.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'sales'
      AND column_name IN ('completed_at', 'cheque_number', 'completion_comment')
    `, { type: QueryTypes.SELECT });
    const existing = (cols || []).map(c => c.column_name);

    if (!existing.includes('completed_at')) {
      await sequelize.query(`ALTER TABLE sales ADD COLUMN completed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL`);
      console.log('✓ Added completed_at');
    }
    if (!existing.includes('cheque_number')) {
      await sequelize.query(`ALTER TABLE sales ADD COLUMN cheque_number VARCHAR(100) DEFAULT NULL`);
      console.log('✓ Added cheque_number');
    }
    if (!existing.includes('completion_comment')) {
      await sequelize.query(`ALTER TABLE sales ADD COLUMN completion_comment TEXT DEFAULT NULL`);
      console.log('✓ Added completion_comment');
    }

    console.log('✅ Migration completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    throw error;
  }
}

async function down() {
  try {
    await sequelize.query(`
      ALTER TABLE sales
      DROP COLUMN IF EXISTS completed_at,
      DROP COLUMN IF EXISTS cheque_number,
      DROP COLUMN IF EXISTS completion_comment
    `);
    console.log('✅ Rollback completed (enum values left as-is)');
  } catch (error) {
    console.error('❌ Rollback failed:', error.message);
    throw error;
  }
}

if (require.main === module) {
  up()
    .then(() => { console.log('Done.'); process.exit(0); })
    .catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { up, down };
