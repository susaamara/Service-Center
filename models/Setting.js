const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Setting = sequelize.define('Setting', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  key: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  value: {
    type: DataTypes.JSONB, // Using JSONB to store various types of setting values
    allowNull: false
  },
  valueType: {
    type: DataTypes.STRING, // To track the type of the value (string, number, boolean, etc.)
    allowNull: false,
    defaultValue: 'string'
  }
}, {
  tableName: 'settings',
  timestamps: true
});

module.exports = Setting;