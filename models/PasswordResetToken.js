const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * Password reset token record.
 * Stores hashed token so raw token is never persisted.
 */
const PasswordResetToken = sequelize.define('PasswordResetToken', {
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
  tokenHash: {
    type: DataTypes.STRING(128),
    allowNull: false,
    field: 'token_hash'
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
  tableName: 'password_reset_tokens',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['expires_at'] },
    { fields: ['token_hash'], unique: true },
  ]
});

module.exports = PasswordResetToken;

