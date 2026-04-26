const { sequelize } = require('../config/database');
const { QueryTypes } = require('sequelize');

/**
 * Migration: Add wage column to products table
 */

async function up() {
    try {
        const [columns] = await sequelize.query(`
            SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'wage'
        `, { type: QueryTypes.SELECT });
        if (columns && columns.length > 0) {
            console.log('wage column already exists. Skipping.');
            return;
        }
        await sequelize.query(`
            ALTER TABLE products ADD COLUMN IF NOT EXISTS wage DECIMAL(10, 2) DEFAULT NULL
        `);
        console.log('Added wage column to products');
    } catch (error) {
        console.error('Migration failed:', error.message);
        throw error;
    }
}

async function down() {
    await sequelize.query(`ALTER TABLE products DROP COLUMN IF EXISTS wage`);
}

if (require.main === module) {
    up().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
module.exports = { up, down };
