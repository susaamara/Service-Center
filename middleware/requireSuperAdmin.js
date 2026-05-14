const { User } = require('../models');

module.exports = async function requireSuperAdmin(req, res, next) {
  try {
    const userId = req.user && req.user.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const user = await User.findByPk(userId);
    const role = String(user?.role || '').toLowerCase();
    const isSuperAdmin = role === 'superadmin' || user?.privileges?.superAdmin === true;
    if (!isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Super Admin only' });
    }

    return next();
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

