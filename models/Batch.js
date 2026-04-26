const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Batch = sequelize.define('Batch', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  batchNumber: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  productId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'products',
      key: 'id'
    }
  },
  supplierId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'suppliers',
      key: 'id'
    }
  },
  manufacturingDate: {
    type: DataTypes.DATE,
    allowNull: true
  },
  expiryDate: {
    type: DataTypes.DATE,
    allowNull: true
  },
  quantityReceived: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  quantityAvailable: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  costPrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  sellingPrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  lastSellingPrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  location: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  isExpired: {
    type: DataTypes.VIRTUAL,
    get() {
      if (this.expiryDate) {
        return new Date() > new Date(this.expiryDate);
      }
      return false;
    }
  },
  daysUntilExpiry: {
    type: DataTypes.VIRTUAL,
    get() {
      if (this.expiryDate) {
        const today = new Date();
        const expiry = new Date(this.expiryDate);
        const diffTime = expiry - today;
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      }
      return null;
    }
  },
  priceDifference: {
    type: DataTypes.VIRTUAL,
    get() {
      if (this.lastSellingPrice && this.sellingPrice) {
        return parseFloat(this.sellingPrice) - parseFloat(this.lastSellingPrice);
      }
      return null;
    }
  },
  priceDifferencePercentage: {
    type: DataTypes.VIRTUAL,
    get() {
      if (this.lastSellingPrice && this.sellingPrice && parseFloat(this.lastSellingPrice) !== 0) {
        const diff = parseFloat(this.sellingPrice) - parseFloat(this.lastSellingPrice);
        return (diff / parseFloat(this.lastSellingPrice)) * 100;
      }
      return null;
    }
  }
}, {
  tableName: 'batches',
  timestamps: true,
  underscored: true
});

module.exports = Batch;