const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const migration = {
  up: async () => {
    // Add the barcodeImagePath column to the products table
    await sequelize.getQueryInterface().addColumn('products', 'barcode_image_path', {
      type: DataTypes.STRING(500),
      allowNull: true,
      after: 'image'  // Add after the image column
    });

    console.log('Added barcode_image_path column to products table');
  },

  down: async () => {
    // Remove the barcodeImagePath column from the products table
    await sequelize.getQueryInterface().removeColumn('products', 'barcode_image_path');

    console.log('Removed barcode_image_path column from products table');
  }
};

module.exports = migration;