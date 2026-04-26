const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Return = sequelize.define('Return', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  returnNumber: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  saleId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'sales',
      key: 'id'
    }
  },
  customerId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  customerName: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  returnType: {
    type: DataTypes.ENUM('customer_return', 'supplier_return'),
    allowNull: false
  },
  returnDate: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  totalItems: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  totalQuantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  refundAmount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0
  },
  refundMethod: {
    type: DataTypes.ENUM('cash', 'card', 'bank_transfer', 'store_credit'),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('pending', 'processed', 'refunded', 'cancelled'),
    defaultValue: 'pending'
  },
  processedById: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  processedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'returns',
  timestamps: true,
  underscored: true
});

module.exports = Return;