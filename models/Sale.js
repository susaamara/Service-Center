const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Sale = sequelize.define('Sale', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  transactionId: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE'
  },
  totalAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: {
      min: 0
    }
  },
  discountAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0.00,
    validate: {
      min: 0
    }
  },
  taxAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0.00,
    validate: {
      min: 0
    }
  },
  netAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: {
      min: 0
    }
  },
  paymentMethod: {
    type: DataTypes.STRING(50),
    defaultValue: 'cash',
    allowNull: false
  },
  status: {
    type: DataTypes.STRING(50),
    defaultValue: 'completed',
    allowNull: false
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'completed_at'
  },
  chequeNumber: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'cheque_number'
  },
  completionComment: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'completion_comment'
  },
  type: {
    type: DataTypes.STRING(50),
    defaultValue: 'sale',
    allowNull: false
  },
  originalSaleId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'sales',
      key: 'id'
    },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  customerName: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'customer_name'
  },
  customerPhone: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'customer_phone'
  },
  customerEmail: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'customer_email'
  },
  customerAddress: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'customer_address'
  },
  customerNotes: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'customer_notes'
  },
  tenderedAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    validate: {
      min: 0
    }
  },
  change: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  receiptPrinted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    field: 'receipt_printed'
  }
}, {
  tableName: 'sales',
  timestamps: true, // Adds createdAt and updatedAt
  underscored: true // Use snake_case for field names
});

module.exports = Sale;