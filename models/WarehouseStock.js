const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WarehouseStock = sequelize.define('WarehouseStock', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  warehouseId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'warehouses',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  productId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'products',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  batchId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'batches',
      key: 'id'
    },
    onDelete: 'SET NULL'
  }
}, {
  tableName: 'warehouse_stock',
  timestamps: true,
  underscored: true,
  indexes: [
    {
      unique: true,
      fields: ['warehouse_id', 'product_id', 'batch_id']
    }
  ]
});

module.exports = WarehouseStock;
