const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Unit = sequelize.define('Unit', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  unitName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
    field: 'unit_name'
  },
  shortName: {
    type: DataTypes.STRING(20),
    allowNull: false,
    unique: true,
    field: 'short_name'
  }
}, {
  tableName: 'units',
  timestamps: true,
  underscored: true
});

module.exports = Unit;
