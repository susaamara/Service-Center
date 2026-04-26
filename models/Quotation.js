const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Quotation = sequelize.define(
  'Quotation',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    quoteNumber: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      field: 'quote_number'
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      field: 'user_id'
    },
    customerId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: 'customers', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      field: 'customer_id'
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
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'draft'
    },
    validUntil: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      field: 'valid_until'
    },
    subtotal: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0
    },
    discountAmount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      field: 'discount_amount'
    },
    taxAmount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      field: 'tax_amount'
    },
    netAmount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      field: 'net_amount'
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    convertedSaleId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: 'sales', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      field: 'converted_sale_id'
    }
  },
  {
    tableName: 'quotations',
    timestamps: true,
    underscored: true
  }
);

module.exports = Quotation;
