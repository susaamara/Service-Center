const { sequelize } = require('../config/database');
const { QueryTypes } = require('sequelize');

/**
 * Migration: Add Unit of Measurement (UOM) tables and product base_unit_id
 * Creates: units, unit_conversions tables; adds base_unit_id to products
 */

async function up() {
  try {
    console.log('Starting migration: Adding UOM tables and product base_unit_id...');

    // Create Units table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS units (
        id SERIAL PRIMARY KEY,
        unit_name VARCHAR(100) NOT NULL UNIQUE,
        short_name VARCHAR(20) NOT NULL UNIQUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('✓ Created units table');

    // Create UnitConversions table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS unit_conversions (
        id SERIAL PRIMARY KEY,
        from_unit_id INTEGER NOT NULL REFERENCES units(id) ON DELETE CASCADE,
        to_unit_id INTEGER NOT NULL REFERENCES units(id) ON DELETE CASCADE,
        conversion_factor DECIMAL(18, 6) NOT NULL CHECK (conversion_factor > 0),
        UNIQUE(from_unit_id, to_unit_id),
        CHECK (from_unit_id != to_unit_id)
      );
    `);
    console.log('✓ Created unit_conversions table');

    // Add base_unit_id to products if not exists
    const [colCheck] = await sequelize.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'products' AND column_name = 'base_unit_id'
    `, { type: QueryTypes.SELECT });

    if (!colCheck || colCheck.length === 0) {
      await sequelize.query(`
        ALTER TABLE products ADD COLUMN base_unit_id INTEGER REFERENCES units(id) ON DELETE SET NULL
      `);
      console.log('✓ Added base_unit_id to products');
    } else {
      console.log('⚠ base_unit_id already exists on products');
    }

    // Seed default units if table is empty
    const rows = await sequelize.query(`
      SELECT COUNT(*)::int as cnt FROM units
    `, { type: QueryTypes.SELECT });

    const unitCount = (Array.isArray(rows) && rows[0] ? rows[0].cnt : 0) || 0;
    if (unitCount === 0) {
      await sequelize.query(`
        INSERT INTO units (unit_name, short_name) VALUES
        ('Piece', 'pcs'),
        ('Kilogram', 'kg'),
        ('Gram', 'g'),
        ('Litre', 'L'),
        ('Millilitre', 'ml'),
        ('Box', 'box'),
        ('Pack', 'pack'),
        ('Dozen', 'dz'),
        ('Meter', 'm'),
        ('Centimeter', 'cm');
      `);
      console.log('✓ Seeded default units');

      // Seed sample conversions (1 Box = 12 pcs, 1 Pack = 6 pcs, 1 Dozen = 12 pcs, 1 kg = 1000 g, 1 L = 1000 ml)
      const [units] = await sequelize.query(`
        SELECT id, short_name FROM units
      `, { type: QueryTypes.SELECT });

      const byShort = (arr) => arr.reduce((m, u) => { m[u.short_name] = u.id; return m; }, {});
      const ids = byShort(units);

      const conversions = [];
      if (ids.box && ids.pcs) conversions.push(`(${ids.box}, ${ids.pcs}, 12)`);
      if (ids.pack && ids.pcs) conversions.push(`(${ids.pack}, ${ids.pcs}, 6)`);
      if (ids.dz && ids.pcs) conversions.push(`(${ids.dz}, ${ids.pcs}, 12)`);
      if (ids.kg && ids.g) conversions.push(`(${ids.kg}, ${ids.g}, 1000)`);
      if (ids.L && ids.ml) conversions.push(`(${ids.L}, ${ids.ml}, 1000)`);

      if (conversions.length) {
        await sequelize.query(`
          INSERT INTO unit_conversions (from_unit_id, to_unit_id, conversion_factor)
          VALUES ${conversions.join(', ')}
        `);
        console.log('✓ Seeded default unit conversions');
      }
    }

    -- Create product_stock_by_unit table for sub-unit stock tracking (optional, for multi-unit scenarios)
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS product_stock_by_unit (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        unit_id INTEGER NOT NULL REFERENCES units(id) ON DELETE CASCADE,
        quantity DECIMAL(18, 4) NOT NULL DEFAULT 0,
        UNIQUE(product_id, unit_id)
      );
    `);
    console.log('✓ Created product_stock_by_unit table');

    -- Stored procedure: Cursor loop through products, convert sub-units to base, update inventory
    await sequelize.query(`
      CREATE OR REPLACE FUNCTION reconcile_product_stock_from_sub_units()
      RETURNS void AS $$
      DECLARE
        prod_cursor CURSOR FOR
          SELECT p.id, COALESCE(p.base_unit_id, (SELECT id FROM units WHERE short_name = 'pcs' LIMIT 1)) AS base_unit_id
          FROM products p WHERE p.is_active = true;
        prod_rec RECORD;
        stock_rec RECORD;
        total_base DECIMAL(18, 4) := 0;
        conv_factor DECIMAL(18, 6);
        inv_qty DECIMAL(18, 4);
      BEGIN
        OPEN prod_cursor;
        LOOP
          FETCH prod_cursor INTO prod_rec;
          EXIT WHEN NOT FOUND;

          total_base := 0;

          -- Sum from product_stock_by_unit: convert each row to base unit
          FOR stock_rec IN
            SELECT psu.unit_id, psu.quantity, uc.conversion_factor
            FROM product_stock_by_unit psu
            LEFT JOIN unit_conversions uc ON uc.from_unit_id = psu.unit_id AND uc.to_unit_id = prod_rec.base_unit_id
            WHERE psu.product_id = prod_rec.id
          LOOP
            IF stock_rec.unit_id = prod_rec.base_unit_id THEN
              total_base := total_base + stock_rec.quantity;
            ELSIF stock_rec.conversion_factor IS NOT NULL THEN
              total_base := total_base + (stock_rec.quantity * stock_rec.conversion_factor);
            ELSE
              -- Try reverse: to_unit -> from_unit (1/factor)
              SELECT 1.0 / uc.conversion_factor INTO conv_factor
              FROM unit_conversions uc
              WHERE uc.to_unit_id = stock_rec.unit_id AND uc.from_unit_id = prod_rec.base_unit_id
              LIMIT 1;
              IF conv_factor IS NOT NULL THEN
                total_base := total_base + (stock_rec.quantity / conv_factor);
              ELSE
                total_base := total_base + stock_rec.quantity;
              END IF;
            END IF;
          END LOOP;

          -- Add main inventory (already in base unit)
          SELECT COALESCE(i.quantity, 0) INTO inv_qty FROM inventory i WHERE i.product_id = prod_rec.id;
          total_base := total_base + COALESCE(inv_qty, 0);

          -- Update or insert inventory
          UPDATE inventory SET quantity = ROUND(total_base)::INTEGER, last_updated = CURRENT_TIMESTAMP
          WHERE product_id = prod_rec.id;
          IF NOT FOUND THEN
            INSERT INTO inventory (product_id, quantity, last_updated)
            VALUES (prod_rec.id, ROUND(total_base)::INTEGER, CURRENT_TIMESTAMP);
          END IF;

          RAISE NOTICE 'Product %: reconciled stock = % (base_unit_id %)', prod_rec.id, ROUND(total_base)::INTEGER, prod_rec.base_unit_id;
        END LOOP;
        CLOSE prod_cursor;
      END;
      $$ LANGUAGE plpgsql;
    `);
    console.log('✓ Created stored procedure reconcile_product_stock_from_sub_units');

    console.log('✅ UOM migration completed successfully!');
  } catch (error) {
    console.error('❌ UOM migration failed:', error.message);
    throw error;
  }
}

async function down() {
  try {
    console.log('Rolling back UOM migration...');

    await sequelize.query(`DROP FUNCTION IF EXISTS reconcile_product_stock_from_sub_units()`);
    await sequelize.query(`DROP TABLE IF EXISTS product_stock_by_unit`);
    await sequelize.query(`ALTER TABLE products DROP COLUMN IF EXISTS base_unit_id`);
    await sequelize.query(`DROP TABLE IF EXISTS unit_conversions`);
    await sequelize.query(`DROP TABLE IF EXISTS units`);

    console.log('✅ UOM rollback completed.');
  } catch (error) {
    console.error('❌ UOM rollback failed:', error.message);
    throw error;
  }
}

if (require.main === module) {
  up()
    .then(() => { console.log('Done.'); process.exit(0); })
    .catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { up, down };
