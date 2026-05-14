const bcrypt = require('bcryptjs');
const { User } = require('../models');

/**
 * Ensures a Super Admin user exists.
 *
 * Defaults (can be overridden by env):
 * - DEFAULT_SUPERADMIN_USERNAME (default: sadmin)
 * - DEFAULT_SUPERADMIN_PASSWORD (default: sadmin123)
 *
 * Set DISABLE_DEFAULT_SUPERADMIN=1 to skip.
 *
 * Behavior:
 * - If a user with role "superadmin" exists, does nothing.
 * - Else upserts the default superadmin by username.
 */
const initializeDefaultSuperAdmin = async () => {
  if (process.env.DISABLE_DEFAULT_SUPERADMIN === 'true' || process.env.DISABLE_DEFAULT_SUPERADMIN === '1') {
    console.log('Default super admin user: skipped (DISABLE_DEFAULT_SUPERADMIN is set).');
    return;
  }

  const username = (process.env.DEFAULT_SUPERADMIN_USERNAME || 'sadmin').trim();
  const password = process.env.DEFAULT_SUPERADMIN_PASSWORD != null && process.env.DEFAULT_SUPERADMIN_PASSWORD !== ''
    ? String(process.env.DEFAULT_SUPERADMIN_PASSWORD)
    : 'sadmin123';

  if (!username) {
    console.log('Default super admin user: skipped (DEFAULT_SUPERADMIN_USERNAME is empty).');
    return;
  }

  const existingSuper = await User.findOne({ where: { role: 'superadmin' } });
  if (existingSuper) {
    console.log('Default super admin user: exists.');
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [user, created] = await User.findOrCreate({
    where: { username },
    defaults: {
      username,
      passwordHash,
      role: 'superadmin',
      firstName: 'Super',
      lastName: 'Admin',
      privileges: { superAdmin: true },
      isActive: true,
    },
  });

  if (!created) {
    user.passwordHash = passwordHash;
    user.role = 'superadmin';
    user.privileges = { ...(user.privileges || {}), superAdmin: true };
    user.isActive = true;
    await user.save();
  }

  console.log(`Default super admin user ${created ? 'created' : 'updated'} (username: "${username}"). Change the password after first login.`);
};

module.exports = { initializeDefaultSuperAdmin };

