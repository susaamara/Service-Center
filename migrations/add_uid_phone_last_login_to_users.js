const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add uid column
    await queryInterface.addColumn('users', 'uid', {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true
    });

    // Add phone column
    await queryInterface.addColumn('users', 'phone', {
      type: DataTypes.STRING(20),
      allowNull: true
    });

    // Add lastLogin column
    await queryInterface.addColumn('users', 'lastLogin', {
      type: DataTypes.DATE,
      allowNull: true
    });

    // Add a default uid value for existing users (since uid is required and unique)
    const users = await queryInterface.sequelize.query(
      'SELECT id, username FROM users',
      { type: queryInterface.sequelize.QueryTypes.SELECT }
    );

    for (const user of users) {
      const uid = `${user.username.substring(0, 6)}${user.id}`.substring(0, 50);
      await queryInterface.sequelize.query(
        'UPDATE users SET uid = :uid WHERE id = :id',
        {
          replacements: { uid, id: user.id },
          type: queryInterface.sequelize.QueryTypes.UPDATE
        }
      );
    }
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('users', 'lastLogin');
    await queryInterface.removeColumn('users', 'phone');
    await queryInterface.removeColumn('users', 'uid');
  }
};