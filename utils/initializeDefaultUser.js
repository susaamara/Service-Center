const bcrypt = require('bcryptjs');
const { User } = require('../models');

/**
 * Creates the first admin user when the users table is empty.
 * Credentials come from environment (e.g. set at build/deploy time):
 *   DEFAULT_ADMIN_USERNAME (default: admin)
 *   DEFAULT_ADMIN_PASSWORD (default: admin123 — change in production)
 * Set DISABLE_DEFAULT_ADMIN=1 to skip.
 */
const initializeDefaultUser = async () => {
  if (process.env.DISABLE_DEFAULT_ADMIN === 'true' || process.env.DISABLE_DEFAULT_ADMIN === '1') {
    console.log('Default admin user: skipped (DISABLE_DEFAULT_ADMIN is set).');
    return;
  }

  const username = (process.env.DEFAULT_ADMIN_USERNAME || 'admin').trim();
  const password = process.env.DEFAULT_ADMIN_PASSWORD != null && process.env.DEFAULT_ADMIN_PASSWORD !== ''
    ? String(process.env.DEFAULT_ADMIN_PASSWORD)
    : 'admin123';

  if (!username) {
    console.log('Default admin user: skipped (DEFAULT_ADMIN_USERNAME is empty).');
    return;
  }

  try {
    const count = await User.count();
    if (count > 0) {
      console.log('Default admin user: skipped (users already exist).');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      username,
      passwordHash,
      role: 'admin',
      firstName: 'Admin',
      privileges: { superAdmin: false },
      isActive: true
    });
    console.log(`Default admin user created (username: "${username}"). Change the password after first login.`);
  } catch (error) {
    console.error('Error creating default admin user:', error.message);
    throw error;
  }
};

module.exports = { initializeDefaultUser };
