/**
 * Seed install-time users (Super Admin + Admin) without starting HTTP server.
 *
 * Reads from environment:
 * - SUPER_ADMIN_USERNAME, SUPER_ADMIN_PASSWORD, SUPER_ADMIN_EMAIL (optional)
 * - ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_EMAIL (optional)
 * - DB_* (DB_NAME, DB_USERNAME, DB_PASSWORD, DB_HOST, DB_PORT)
 *
 * Behavior:
 * - Creates/updates the specified users (idempotent by username).
 * - Does NOT delete existing users.
 */
require('dotenv').config();
require('../models');
const bcrypt = require('bcryptjs');
const { sequelize } = require('../config/database');
const { User } = require('../models');
const { initializeDefaultSettings } = require('../utils/initializeSettings');

function requiredEnv(name) {
  const v = process.env[name];
  if (v == null || String(v).trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return String(v).trim();
}

async function upsertUser({ username, password, email, role, privileges }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const [user, created] = await User.findOrCreate({
    where: { username },
    defaults: {
      username,
      passwordHash,
      email: email || null,
      role,
      privileges,
      isActive: true,
      firstName: role === 'admin' ? 'Admin' : 'User',
    },
  });

  // Keep it simple: always ensure password + role + privileges match installer inputs.
  user.passwordHash = passwordHash;
  user.role = role;
  user.isActive = true;
  user.privileges = privileges || {};
  if (email) user.email = email;
  await user.save();

  return { username: user.username, created };
}

(async () => {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: false });
    await initializeDefaultSettings();

    const superUsername = requiredEnv('SUPER_ADMIN_USERNAME');
    const superPassword = requiredEnv('SUPER_ADMIN_PASSWORD');
    const superEmail = process.env.SUPER_ADMIN_EMAIL ? String(process.env.SUPER_ADMIN_EMAIL).trim() : null;

    const adminUsername = requiredEnv('ADMIN_USERNAME');
    const adminPassword = requiredEnv('ADMIN_PASSWORD');
    const adminEmail = process.env.ADMIN_EMAIL ? String(process.env.ADMIN_EMAIL).trim() : null;

    const superRes = await upsertUser({
      username: superUsername,
      password: superPassword,
      email: superEmail,
      role: 'superadmin',
      privileges: { superAdmin: true },
    });

    const adminRes = await upsertUser({
      username: adminUsername,
      password: adminPassword,
      email: adminEmail,
      role: 'admin',
      privileges: { superAdmin: false },
    });

    console.log('Install user seeding finished.');
    console.log(`Super Admin: ${superRes.username} (${superRes.created ? 'created' : 'updated'})`);
    console.log(`Admin: ${adminRes.username} (${adminRes.created ? 'created' : 'updated'})`);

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

