const User = require('./User');
const Category = require('./Category');
const Unit = require('./Unit');
const UnitConversion = require('./UnitConversion');
const Product = require('./Product');
const Inventory = require('./Inventory');
const Sale = require('./Sale');
const SaleItem = require('./SaleItem');
const Setting = require('./Setting');
const PasswordResetToken = require('./PasswordResetToken');
const PasswordResetOtp = require('./PasswordResetOtp');
const Supplier = require('./Supplier');
const Batch = require('./Batch');
const GRN = require('./GRN');
const GRNItem = require('./GRNItem');
const StockAdjustment = require('./StockAdjustment');
const Return = require('./Return');
const ReturnItem = require('./ReturnItem');
const DummyTransaction = require('./DummyTransaction');
const Warehouse = require('./Warehouse');
const WarehouseStock = require('./WarehouseStock');
const Customer = require('./Customer');
const Quotation = require('./Quotation');
const QuotationItem = require('./QuotationItem');
const VehicleType = require('./VehicleType');

// Define associations
const defineAssociations = () => {
  // User has many Sales (alias 'userSales' to avoid conflict with table name 'sales')
  User.hasMany(Sale, { foreignKey: 'userId', as: 'userSales' });
  Sale.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  User.hasMany(DummyTransaction, { foreignKey: 'userId', as: 'dummyTransactions' });
  DummyTransaction.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // Password reset tokens
  User.hasMany(PasswordResetToken, { foreignKey: 'userId', as: 'passwordResetTokens' });
  PasswordResetToken.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // Password reset OTPs
  User.hasMany(PasswordResetOtp, { foreignKey: 'userId', as: 'passwordResetOtps' });
  PasswordResetOtp.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // Unit relationships
  Unit.hasMany(UnitConversion, { foreignKey: 'fromUnitId', as: 'conversionsFrom' });
  Unit.hasMany(UnitConversion, { foreignKey: 'toUnitId', as: 'conversionsTo' });
  UnitConversion.belongsTo(Unit, { foreignKey: 'fromUnitId', as: 'fromUnit' });
  UnitConversion.belongsTo(Unit, { foreignKey: 'toUnitId', as: 'toUnit' });

  Unit.hasMany(Product, { foreignKey: 'baseUnitId', as: 'productsWithBaseUnit' });
  Product.belongsTo(Unit, { foreignKey: 'baseUnitId', as: 'baseUnit' });

  // Category has many Products
  Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' });
  Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

  // Category self-referencing for hierarchy
  Category.hasMany(Category, { foreignKey: 'parentId', as: 'subCategories' });
  Category.belongsTo(Category, { foreignKey: 'parentId', as: 'parentCategory' });

  // Product has one Inventory record
  Product.hasOne(Inventory, { foreignKey: 'productId', as: 'inventory' });
  Inventory.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  // Product belongs to many SaleItems
  Product.hasMany(SaleItem, { foreignKey: 'productId', as: 'saleItems' });
  SaleItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  // Sale has many SaleItems
  Sale.hasMany(SaleItem, { foreignKey: 'saleId', as: 'items' });
  SaleItem.belongsTo(Sale, { foreignKey: 'saleId', as: 'sale' });

  // User can update inventory
  User.hasMany(Inventory, { foreignKey: 'updatedById', as: 'updatedInventory' });
  Inventory.belongsTo(User, { foreignKey: 'updatedById', as: 'updatedBy' });

  // Supplier relationships
  Supplier.hasMany(GRN, { foreignKey: 'supplierId', as: 'grns' });
  GRN.belongsTo(Supplier, { foreignKey: 'supplierId', as: 'supplier' });

  // Batch relationships
  Product.hasMany(Batch, { foreignKey: 'productId', as: 'batches' });
  Batch.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  Supplier.hasMany(Batch, { foreignKey: 'supplierId', as: 'batches' });
  Batch.belongsTo(Supplier, { foreignKey: 'supplierId', as: 'supplier' });

  // GRN relationships
  GRN.hasMany(GRNItem, { foreignKey: 'grnId', as: 'items' });
  GRNItem.belongsTo(GRN, { foreignKey: 'grnId', as: 'grn' });

  GRN.belongsTo(User, { foreignKey: 'receivedById', as: 'receivedBy' });
  User.hasMany(GRN, { foreignKey: 'receivedById', as: 'receivedGRNs' });

  Product.hasMany(GRNItem, { foreignKey: 'productId', as: 'grnItems' });
  GRNItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  // Stock Adjustment relationships
  StockAdjustment.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
  Product.hasMany(StockAdjustment, { foreignKey: 'productId', as: 'adjustments' });

  StockAdjustment.belongsTo(Batch, { foreignKey: 'batchId', as: 'batch' });
  Batch.hasMany(StockAdjustment, { foreignKey: 'batchId', as: 'adjustments' });

  StockAdjustment.belongsTo(User, { foreignKey: 'adjustedById', as: 'adjustedBy' });
  User.hasMany(StockAdjustment, { foreignKey: 'adjustedById', as: 'stockAdjustments' });

  StockAdjustment.belongsTo(User, { foreignKey: 'approvedById', as: 'approvedBy' });
  User.hasMany(StockAdjustment, { foreignKey: 'approvedById', as: 'approvedAdjustments' });

  // Return relationships
  Return.hasMany(ReturnItem, { foreignKey: 'returnId', as: 'items' });
  ReturnItem.belongsTo(Return, { foreignKey: 'returnId', as: 'return' });

  Return.belongsTo(Sale, { foreignKey: 'saleId', as: 'sale' });
  Sale.hasMany(Return, { foreignKey: 'saleId', as: 'returns' });

  Return.belongsTo(User, { foreignKey: 'processedById', as: 'processedBy' });
  User.hasMany(Return, { foreignKey: 'processedById', as: 'processedReturns' });

  Product.hasMany(ReturnItem, { foreignKey: 'productId', as: 'returnItems' });
  ReturnItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  ReturnItem.belongsTo(Batch, { foreignKey: 'batchId', as: 'batch' });
  Batch.hasMany(ReturnItem, { foreignKey: 'batchId', as: 'returnItems' });

  // Warehouse relationships
  Warehouse.hasMany(Warehouse, { foreignKey: 'parentId', as: 'subWarehouses' });
  Warehouse.belongsTo(Warehouse, { foreignKey: 'parentId', as: 'parentWarehouse' });

  Warehouse.hasMany(WarehouseStock, { foreignKey: 'warehouseId', as: 'stock' });
  WarehouseStock.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });

  Warehouse.hasMany(Product, { foreignKey: 'warehouseId', as: 'products' });
  Product.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'warehouse' });

  Product.hasMany(WarehouseStock, { foreignKey: 'productId', as: 'warehouseStock' });
  WarehouseStock.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  Batch.hasMany(WarehouseStock, { foreignKey: 'batchId', as: 'warehouseStock' });
  WarehouseStock.belongsTo(Batch, { foreignKey: 'batchId', as: 'batch' });

  GRN.belongsTo(Warehouse, { foreignKey: 'warehouseId', as: 'destinationWarehouse' });
  Warehouse.hasMany(GRN, { foreignKey: 'warehouseId', as: 'grns' });

  // Quotations (sales quotes — convert to sale when accepted)
  User.hasMany(Quotation, { foreignKey: 'userId', as: 'quotations' });
  Quotation.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  Customer.hasMany(Quotation, { foreignKey: 'customerId', as: 'quotations' });
  Quotation.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });

  Quotation.hasMany(QuotationItem, { foreignKey: 'quotationId', as: 'items' });
  QuotationItem.belongsTo(Quotation, { foreignKey: 'quotationId', as: 'quotation' });

  Quotation.belongsTo(Sale, { foreignKey: 'convertedSaleId', as: 'convertedSale' });

  Product.hasMany(QuotationItem, { foreignKey: 'productId', as: 'quotationItems' });
  QuotationItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
};

// Run once at load so associations exist before any HTTP request (server listens before connectDB finishes).
defineAssociations();

/**
 * Defensive: if Sale↔User was not registered (rare load-order / hot-reload cases), register it.
 */
function ensureSaleUserAssociation() {
  try {
    // Use current User/Sale classes (hot-reload can leave a stale `associations.user` key that
    // does not match the User passed into eager loads → "User is not associated to Sale!").
    const links =
      typeof Sale.getAssociations === 'function' ? Sale.getAssociations(User) : [];
    const alive = links.some((a) => a && a.target === User);
    if (!alive) {
      if (Sale.associations && Sale.associations.user) {
        try {
          delete Sale.associations.user;
        } catch (_) {}
      }
      if (User.associations && User.associations.userSales) {
        try {
          delete User.associations.userSales;
        } catch (_) {}
      }
      User.hasMany(Sale, { foreignKey: 'userId', as: 'userSales' });
      Sale.belongsTo(User, { foreignKey: 'userId', as: 'user' });
    }
  } catch (e) {
    console.error('ensureSaleUserAssociation:', e.message);
  }
}
ensureSaleUserAssociation();

module.exports = {
  User,
  Category,
  Unit,
  UnitConversion,
  Product,
  Inventory,
  Sale,
  SaleItem,
  Setting,
  PasswordResetToken,
  PasswordResetOtp,
  Supplier,
  Batch,
  GRN,
  GRNItem,
  StockAdjustment,
  Return,
  ReturnItem,
  DummyTransaction,
  Warehouse,
  WarehouseStock,
  Customer,
  VehicleType,
  Quotation,
  QuotationItem,
  defineAssociations,
  ensureSaleUserAssociation
};