const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReturnItem = sequelize.define('ReturnItem', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  returnId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'returns',
      key: 'id'
    }
  },
  productId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'products',
      key: 'id'
    }
  },
  batchId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'batches',
      key: 'id'
    }
  },
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  unitPrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  totalPrice: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false
  },
  reason: {
    type: DataTypes.ENUM(
      'damaged', 'expired', 'wrong_item', 'quality_issue', 
      'customer_changed_mind', 'other'
    ),
    allowNull: true
  },
  condition: {
    type: DataTypes.ENUM('good', 'damaged', 'defective'),
    allowNull: true
  },
  restock: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'return_items',
  timestamps: true,
  underscored: true
});

module.exports = ReturnItem;