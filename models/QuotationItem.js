const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const QuotationItem = sequelize.define(
  'QuotationItem',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    quotationId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'quotations', key: 'id' },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
      field: 'quotation_id'
    },
    productId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: 'products', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      field: 'product_id'
    },
    productName: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'product_name'
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      validate: { min: 1 }
    },
    unitPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      field: 'unit_price'
    },
    discountAmount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      field: 'discount_amount'
    },
    lineTotal: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
      field: 'line_total'
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'sort_order'
    }
  },
  {
    tableName: 'quotation_items',
    timestamps: true,
    underscored: true
  }
);

module.exports = QuotationItem;
