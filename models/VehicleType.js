const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const VehicleType = sequelize.define('VehicleType', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  icon: {
    // Emoji or short text (e.g. 🚗)
    type: DataTypes.STRING(20),
    allowNull: true
  },
  defaultServiceKm: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'default_service_km',
    validate: { min: 0 }
  },
  nextServiceMonths: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'next_service_months',
    validate: { min: 0 }
  }
}, {
  tableName: 'vehicle_types',
  timestamps: true,
  underscored: true
});

module.exports = VehicleType;

