const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const UnitConversion = sequelize.define('UnitConversion', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  fromUnitId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'units', key: 'id' },
    onDelete: 'CASCADE',
    field: 'from_unit_id'
  },
  toUnitId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'units', key: 'id' },
    onDelete: 'CASCADE',
    field: 'to_unit_id'
  },
  conversionFactor: {
    type: DataTypes.DECIMAL(18, 6),
    allowNull: false,
    validate: { min: 0 },
    field: 'conversion_factor'
  }
}, {
  tableName: 'unit_conversions',
  timestamps: false,
  underscored: true,
  indexes: [
    { unique: true, fields: ['from_unit_id', 'to_unit_id'] }
  ]
});

module.exports = UnitConversion;
