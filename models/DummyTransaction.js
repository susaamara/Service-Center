const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DummyTransaction = sequelize.define('DummyTransaction', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    transactionId: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    totalAmount: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0
    },
    paymentMethod: {
        type: DataTypes.STRING,
        allowNull: true
    },
    status: {
        type: DataTypes.STRING,
        defaultValue: 'completed'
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
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    mode: {
        type: DataTypes.STRING,
        defaultValue: 'DUMMY'
    },
    IsManualEntry: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    type: {
        type: DataTypes.STRING,
        defaultValue: 'dummy sales'
    },
    payload: {
        type: DataTypes.JSONB,
        allowNull: false
    },
    createdAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
    },
    receiptPrinted: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'receipt_printed'
    }
}, {
    tableName: 'dummy_transactions',
    timestamps: false
});

module.exports = DummyTransaction;
