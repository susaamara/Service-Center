const { DataTypes } = require('sequelize');

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // First, update existing users to have uid values if they don't have one
    await queryInterface.sequelize.query(`
      UPDATE users 
      SET uid = CONCAT(LEFT(username, 6), id) 
      WHERE uid IS NULL OR uid = ''
    `);

    // Now make the uid column required (NOT NULL)
    await queryInterface.changeColumn('users', 'uid', {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Make uid column nullable again
    await queryInterface.changeColumn('users', 'uid', {
      type: DataTypes.STRING(50),
      allowNull: true,
      unique: true
    });
  }
};