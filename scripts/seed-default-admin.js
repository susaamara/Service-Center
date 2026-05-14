/**
 * Run default settings + default admin without starting the HTTP server.
 * Loads .env (DEFAULT_ADMIN_USERNAME, DEFAULT_ADMIN_PASSWORD, DB_*).
 */
require('dotenv').config();
require('../models');
const { sequelize } = require('../config/database');
const { initializeDefaultSettings } = require('../utils/initializeSettings');
const { initializeDefaultSuperAdmin } = require('../utils/initializeDefaultSuperAdmin');
const { initializeDefaultUser } = require('../utils/initializeDefaultUser');

(async () => {
  try {
    await sequelize.authenticate();
    const useAlter = process.env.NODE_ENV !== 'production';
    await sequelize.sync({ alter: useAlter });
    await initializeDefaultSettings();
    await initializeDefaultSuperAdmin();
    await initializeDefaultUser();
    console.log('Seed finished.');
    await sequelize.close();
    process.exit(0);
  } catch (err) {
    console.error(err);
    try {
      await sequelize.close();
    } catch (e) {}
    process.exit(1);
  }
})();
