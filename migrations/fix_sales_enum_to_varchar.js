/**
 * Fix: Convert sales table enum columns to VARCHAR so sync does not fail with
 * "default for column payment_method cannot be cast automatically to type enum_sales_payment_method"
 * Run once: node migrations/fix_sales_enum_to_varchar.js
 */
const { sequelize } = require('../config/database');

async function run() {
  try {
    const dialect = sequelize.getDialect();
    if (dialect !== 'postgres') {
      console.log('PostgreSQL only; skip.');
      process.exit(0);
      return;
    }

    await sequelize.authenticate();

    const cols = [
      { column: 'payment_method', default: 'cash' },
      { column: 'status', default: 'completed' },
      { column: 'type', default: 'sale' }
    ];

    for (const { column, default: def } of cols) {
      try {
        await sequelize.query(`ALTER TABLE sales ALTER COLUMN ${column} DROP DEFAULT`);
      } catch (e) {
        if (!/does not exist/.test(e.message)) console.warn('Drop default:', e.message);
      }
      try {
        await sequelize.query(
          `ALTER TABLE sales ALTER COLUMN ${column} TYPE VARCHAR(50) USING ${column}::text`
        );
        console.log(`✓ ${column} -> VARCHAR(50)`);
      } catch (e) {
        if (/already.*character varying|type.*varchar/i.test(e.message)) {
          console.log(`✓ ${column} already VARCHAR`);
        } else {
          throw e;
        }
      }
      try {
        await sequelize.query(`ALTER TABLE sales ALTER COLUMN ${column} SET DEFAULT '${def}'`);
      } catch (e) {
        console.warn('Set default:', e.message);
      }
    }

    console.log('Done. You can start the server again.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  }
}

run();
