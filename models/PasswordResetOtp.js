const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * Password reset OTP record.
 * Stores hashed OTP so raw OTP is never persisted.
 */
const PasswordResetOtp = sequelize.define('PasswordResetOtp', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    field: 'user_id'
  },
  otpHash: {
    type: DataTypes.STRING(128),
    allowNull: false,
    field: 'otp_hash'
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'expires_at'
  },
  usedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'used_at'
  },
  requestIp: {
    type: DataTypes.STRING(64),
    allowNull: true,
    field: 'request_ip'
  }
}, {
  tableName: 'password_reset_otps',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['expires_at'] },
    { fields: ['otp_hash'], unique: true },
  ]
});

module.exports = PasswordResetOtp;

