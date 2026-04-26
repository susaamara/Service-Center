const { sequelize, connectDB } = require("../config/database");
const {
  Warehouse,
  Category,
  Supplier,
  ReturnItem,
  Return,
  SaleItem,
  Sale,
  DummyTransaction,
  StockAdjustment,
  GRNItem,
  WarehouseStock,
  Inventory,
  Batch,
  GRN,
  Product,
} = require("../models");

async function freshDbSetup() {
  try {
    await connectDB();
    const t = await sequelize.transaction();

    console.log("Clearing existing data...");
    // Transaction history (order matters for FK constraints)
    await ReturnItem.destroy({ where: {}, force: true, transaction: t });
    await Return.destroy({ where: {}, force: true, transaction: t });
    await SaleItem.destroy({ where: {}, force: true, transaction: t });
    await Sale.destroy({ where: {}, force: true, transaction: t });
    await DummyTransaction.destroy({ where: {}, force: true, transaction: t });
    await StockAdjustment.destroy({ where: {}, force: true, transaction: t });
    await GRNItem.destroy({ where: {}, force: true, transaction: t });
    await WarehouseStock.destroy({ where: {}, force: true, transaction: t });
    await Inventory.destroy({ where: {}, force: true, transaction: t });
    await Batch.destroy({ where: {}, force: true, transaction: t });
    await GRN.destroy({ where: {}, force: true, transaction: t });
    await Product.destroy({ where: {}, force: true, transaction: t });
    await Category.destroy({ where: {}, force: true, transaction: t });
    await Supplier.destroy({ where: {}, force: true, transaction: t });
    await sequelize.query("UPDATE warehouses SET parent_id = NULL", { transaction: t });
    await Warehouse.destroy({ where: {}, force: true, transaction: t });

    console.log("Seeding initial data...");
    const [mainStore, shopFloor, coldStorage] = await Warehouse.bulkCreate(
      [
        { name: "Main Store", location: "Head Office", type: "Store" },
        { name: "Shop Floor", location: "Retail Floor", type: "Store" },
        { name: "Cold Storage", location: "Warehouse", type: "Cold" },
      ],
      { transaction: t }
    );
    const [electronics, groceries] = await Category.bulkCreate(
      [
        { name: "Electronics", description: "Electronic items and accessories" },
        { name: "Groceries", description: "Food and grocery items" },
      ],
      { transaction: t }
    );
    await Supplier.create(
      { name: "General Supplier", contactPerson: "Contact", isActive: true },
      { transaction: t }
    );

    await t.commit();
    console.log("Fresh database setup completed successfully.");
  } catch (err) {
    if (typeof t !== 'undefined') await t.rollback();
    console.error("Setup failed:", err);
    throw err;
  } finally {
    try {
      await sequelize.close();
    } catch (e) {}
    process.exit(0);
  }
}

freshDbSetup();
