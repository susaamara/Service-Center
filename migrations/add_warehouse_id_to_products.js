const { sequelize } = require('../config/database');

async function addWarehouseIdToProducts() {
  try {
    await sequelize.authenticate();
    await sequelize.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL`);
    console.log('Added warehouse_id to products');
  } catch (e) { console.error(e); throw e; }
  finally { try { await sequelize.close(); } catch (_) {} }
}
if (require.main === module) addWarehouseIdToProducts().then(() => process.exit(0)).catch(() => process.exit(1));
module.exports = { addWarehouseIdToProducts };
