const { Sequelize } = require('sequelize');
require('dotenv').config();

// Database connection
const sequelize = new Sequelize(
  process.env.DB_NAME || 'newpos',
  process.env.DB_USERNAME || 'postgres',
  process.env.DB_PASSWORD || 'password',
  {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    
    // Pool configuration
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000
    },
    
    // Retry configuration
    retry: {
      match: [
        /SQLITE_BUSY/,
        /SQLITE_BUSY/,
        /SQLITE_BUSY/,
        /SequelizeConnectionError/,
        /SequelizeConnectionRefusedError/,
        /SequelizeHostNotFoundError/,
        /SequelizeHostNotReachableError/,
        /SequelizeInvalidConnectionError/,
        /SequelizeConnectionTimedOutError/
      ],
      max: 5
    }
  }
);

// Retry connection with backoff
const connectDB = async (retries = 5, delayMs = 2000) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await sequelize.authenticate();
      console.log('Database connected successfully.');

      // In production, skip alter for faster startup; use migrations for schema changes
      const useAlter = process.env.NODE_ENV !== 'production';
      await sequelize.sync({ alter: useAlter });
      console.log('Database synchronized.');

      const { initializeDefaultSettings } = require('../utils/initializeSettings');
      const { initializeDefaultSuperAdmin } = require('../utils/initializeDefaultSuperAdmin');
      const { initializeDefaultUser } = require('../utils/initializeDefaultUser');
      await initializeDefaultSettings();
      await initializeDefaultSuperAdmin();
      await initializeDefaultUser();

      // Register cloud DB replication hooks (dual-write when cloud sync enabled in settings)
      const { Setting } = require('../models');
      const { registerCloudReplicationHooks } = require('../utils/cloudDb');
      const getSettings = async () => {
        const rows = await Setting.findAll();
        const o = {};
        rows.forEach((r) => { o[r.key] = r.value; });
        return o;
      };
      registerCloudReplicationHooks(getSettings);

      return;
    } catch (error) {
      const isLast = attempt === retries;
      console.error(
        `Database connection attempt ${attempt}/${retries} failed:`,
        error.message
      );
      if (isLast) {
        const host = process.env.DB_HOST || 'localhost';
        const port = process.env.DB_PORT || 5432;
        const name = process.env.DB_NAME || 'newpos';
        const user = process.env.DB_USERNAME || 'postgres';
        console.error('\n--- Database connection failed (server will stay up on port). ---');
        console.error('Trying to connect to:', `postgresql://${user}@${host}:${port}/${name}`);
        console.error('Check: 1) PostgreSQL is running  2) .env has correct DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, DB_PASSWORD');
        console.error('If you have no .env file, copy .env.example to .env and set DB_PASSWORD.');
        console.error('Example: DB_HOST=localhost DB_PORT=5432 DB_NAME=newpos DB_USERNAME=postgres DB_PASSWORD=yourpassword\n');
        throw error;
      }
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
};

module.exports = { sequelize, connectDB };