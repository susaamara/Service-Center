const { Sequelize, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

async function addImageColumn() {
  try {
    // Add the image column to the products table
    await sequelize.query(`
      ALTER TABLE products 
      ADD COLUMN IF NOT EXISTS image VARCHAR(500)
    `);
    
    console.log('Successfully added image column to products table');
  } catch (error) {
    console.error('Error adding image column:', error);
  } finally {
    await sequelize.close();
  }
}

addImageColumn();