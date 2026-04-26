const { sequelize } = require('../config/database');

async function addIsActiveToProducts() {
  try {
    await sequelize.authenticate();
    await sequelize.query(`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
    `);
    console.log('Added is_active to products (if missing)');
  } catch (e) {
    console.error(e);
    throw e;
  } finally {
    try {
      await sequelize.close();
    } catch (_) {}
  }
}

if (require.main === module) {
  addIsActiveToProducts()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = { addIsActiveToProducts };
