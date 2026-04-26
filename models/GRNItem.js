const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const GRNItem = sequelize.define('GRNItem', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  grnId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'grns',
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
  batchNumber: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  quantityOrdered: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  quantityReceived: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  unitCost: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  totalCost: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false
  },
  sellingPrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  expiryDate: {
    type: DataTypes.DATE,
    allowNull: true
  },
  manufacturingDate: {
    type: DataTypes.DATE,
    allowNull: true
  },
  location: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  remarks: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'grn_items',
  timestamps: true,
  underscored: true
});

module.exports = GRNItem;