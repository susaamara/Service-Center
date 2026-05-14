const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { User, PasswordResetToken, PasswordResetOtp } = require('../models');
const auth = require('../middleware/auth');

const roleLower = (r) => String(r || '').toLowerCase();
const isOneOfRoles = (user, roles) => roles.includes(roleLower(user?.role));

async function getRequester(req) {
  const id = req.user && req.user.id;
  if (!id) return null;
  return await User.findByPk(id);
}

async function requireUserManagementAccess(req, res) {
  const requester = await getRequester(req);
  if (!requester) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return null;
  }
  // Allow user management for manager/admin/superadmin
  if (!isOneOfRoles(requester, ['manager', 'admin', 'superadmin'])) {
    res.status(403).json({ success: false, message: 'Forbidden' });
    return null;
  }
  return requester;
}

async function ensureNotLastSuperAdmin(changingUserId) {
  const count = await User.count({ where: { role: 'superadmin' } });
  // If there is only 1 superadmin, prevent operations that would remove it.
  return !(count <= 1 && changingUserId);
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function makeRawToken() {
  return crypto.randomBytes(32).toString('hex');
}

function normalizePhone(raw) {
  const s = String(raw || '').trim();
  const digits = s.replace(/\D/g, '');
  // Sri Lanka local 10-digit mobile normalization: keep last 10
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function makeOtp6() {
  const n = crypto.randomInt(0, 1_000_000);
  return String(n).padStart(6, '0');
}

// Basic in-memory throttling (per-process)
const throttle = new Map();
function isThrottled(key, windowMs, max) {
  const now = Date.now();
  const row = throttle.get(key) || { ts: [], blockUntil: 0 };
  if (row.blockUntil && row.blockUntil > now) return true;
  row.ts = row.ts.filter((t) => now - t < windowMs);
  row.ts.push(now);
  if (row.ts.length > max) {
    row.blockUntil = now + windowMs;
    throttle.set(key, row);
    return true;
  }
  throttle.set(key, row);
  return false;
}

// @route   GET api/users
// @desc    Get all users
// @access  Private (Manager/Admin only)
router.get('/', auth, async (req, res) => {
  try {
    const requester = await requireUserManagementAccess(req, res);
    if (!requester) return;
    const { role } = req.query;

    let whereClause = {};
    if (role) {
      whereClause.role = role;
    }

    // Non-superadmins should not see superadmin users at all
    if (roleLower(requester.role) !== 'superadmin') {
      whereClause.role = whereClause.role
        ? { [Op.and]: [whereClause.role, { [Op.ne]: 'superadmin' }] }
        : { [Op.ne]: 'superadmin' };
    }

    const users = await User.findAll({ where: whereClause });

    res.json({
      success: true,
      count: users.length,
      data: users.map(user => ({
        id: user.id,
        uid: user.uid,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        phone: user.phone,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
        privileges: user.privileges || {},
        createdAt: user.createdAt
      }))
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   GET api/users/:id
// @desc    Get user by ID
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const requester = await requireUserManagementAccess(req, res);
    if (!requester) return;
    const user = await User.findByPk(parseInt(req.params.id));

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (roleLower(user.role) === 'superadmin' && roleLower(requester.role) !== 'superadmin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    res.json({
      success: true,
      data: {
        id: user.id,
        uid: user.uid,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        phone: user.phone,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
        privileges: user.privileges || {},
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/register
// @desc    Register a new user
// @access  Private (Manager/Admin only)
router.post('/register', auth, [
  body('uid').trim().isAlphanumeric().isLength({ min: 6, max: 50 }).withMessage('UID must be 6-50 alphanumeric characters'),
  body('username').trim().isLength({ min: 3 }).withMessage('Username must be at least 3 characters'),
  body('email').isEmail().withMessage('Please include a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required'),
  body('role').isIn(['cashier', 'manager', 'admin', 'superadmin']).withMessage('Role must be cashier, manager, admin, or superadmin')
], async (req, res) => {
  try {
    const requester = await requireUserManagementAccess(req, res);
    if (!requester) return;

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { uid, username, email, password, firstName, lastName, role } = req.body;

    if (roleLower(role) === 'superadmin' && roleLower(requester.role) !== 'superadmin') {
      return res.status(403).json({ success: false, message: 'Only Super Admin can create Super Admin users' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ where: { [Op.or]: [{ uid }, { username }, { email }] } });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create new user
    const newUser = await User.create({
      uid,
      username,
      email,
      firstName,
      lastName,
      role,
      passwordHash: hashedPassword
    });

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        role: newUser.role,
        teamName: newUser.teamName,
        colorCode: newUser.colorCode,
        createdAt: newUser.createdAt
      }
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/users/:id
// @desc    Update user
// @access  Private (Manager/Admin or self)
router.put('/:id', auth, [
  body('username').optional().trim().isLength({ min: 3 }).withMessage('Username must be at least 3 characters'),
  body('email').optional().isEmail().withMessage('Please include a valid email'),
  body('firstName').optional().trim().notEmpty().withMessage('First name cannot be empty'),
  body('lastName').optional().trim().notEmpty().withMessage('Last name cannot be empty'),
  body('role').optional().isIn(['cashier', 'manager', 'admin', 'superadmin']).withMessage('Role must be cashier, manager, admin, or superadmin'),
  body('phone').optional().isMobilePhone().withMessage('Please provide a valid phone number'),
  body('privileges').optional().custom((v) => v == null || (typeof v === 'object' && !Array.isArray(v))).withMessage('privileges must be an object')
], async (req, res) => {
  try {
    const requester = await requireUserManagementAccess(req, res);
    if (!requester) return;

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const userId = parseInt(req.params.id);
    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const requesterIsSuper = roleLower(requester.role) === 'superadmin';
    const targetIsSuper = roleLower(user.role) === 'superadmin';

    if (targetIsSuper && !requesterIsSuper) {
      return res.status(403).json({ success: false, message: 'Only Super Admin can modify Super Admin users' });
    }

    // Prepare update fields
    const updateFields = {};

    // Only update fields that are provided in the request
    if (req.body.username) updateFields.username = req.body.username;
    if (req.body.email) updateFields.email = req.body.email;
    if (req.body.firstName) updateFields.firstName = req.body.firstName;
    if (req.body.lastName) updateFields.lastName = req.body.lastName;
    if (req.body.role) {
      const newRole = roleLower(req.body.role);
      if (newRole === 'superadmin' && !requesterIsSuper) {
        return res.status(403).json({ success: false, message: 'Only Super Admin can assign Super Admin role' });
      }
      if (targetIsSuper && newRole !== 'superadmin') {
        const ok = await ensureNotLastSuperAdmin(userId);
        if (!ok) {
          return res.status(400).json({ success: false, message: 'Cannot downgrade the last Super Admin user' });
        }
      }
      updateFields.role = newRole;
    }
    if (req.body.phone) updateFields.phone = req.body.phone;
    if (req.body.isActive !== undefined) updateFields.isActive = req.body.isActive;
    if (req.body.privileges !== undefined) {
      // Prevent non-superadmins from toggling legacy superAdmin flag.
      if (!requesterIsSuper && req.body.privileges && req.body.privileges.superAdmin !== undefined) {
        return res.status(403).json({ success: false, message: 'Only Super Admin can change super admin privilege' });
      }
      updateFields.privileges = { ...(user.privileges || {}), ...req.body.privileges };
    }

    // Handle password update separately
    if (req.body.password) {
      const salt = await bcrypt.genSalt(10);
      updateFields.passwordHash = await bcrypt.hash(req.body.password, salt);
    }

    await user.update(updateFields);

    res.json({
      success: true,
      message: 'User updated successfully',
      data: {
        id: user.id,
        uid: user.uid,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        phone: user.phone,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
        privileges: user.privileges || {},
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   DELETE api/users/:id
// @desc    Delete user
// @access  Private (Manager/Admin only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const requester = await requireUserManagementAccess(req, res);
    if (!requester) return;

    const userId = parseInt(req.params.id);
    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const targetRole = roleLower(user.role);
    const requesterIsSuper = roleLower(requester.role) === 'superadmin';

    if (targetRole === 'superadmin') {
      if (!requesterIsSuper) return res.status(403).json({ success: false, message: 'Only Super Admin can delete Super Admin users' });
      const ok = await ensureNotLastSuperAdmin(userId);
      if (!ok) return res.status(400).json({ success: false, message: 'Cannot delete the last Super Admin user' });
    }
    if (targetRole === 'admin') {
      return res.status(400).json({ success: false, message: 'Cannot delete admin user' });
    }

    await user.destroy();

    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   PUT api/users/:id/status
// @desc    Update user status (activate/suspend)
// @access  Private (Manager/Admin only)
router.put('/:id/status', auth, async (req, res) => {
  try {
    const requester = await requireUserManagementAccess(req, res);
    if (!requester) return;

    const userId = parseInt(req.params.id);
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'isActive must be a boolean value'
      });
    }

    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const requesterIsSuper = roleLower(requester.role) === 'superadmin';
    const targetIsSuper = roleLower(user.role) === 'superadmin';
    if (targetIsSuper && !requesterIsSuper) {
      return res.status(403).json({ success: false, message: 'Only Super Admin can change status of Super Admin users' });
    }
    if (targetIsSuper && isActive === false) {
      const ok = await ensureNotLastSuperAdmin(userId);
      if (!ok) return res.status(400).json({ success: false, message: 'Cannot suspend the last Super Admin user' });
    }

    await user.update({ isActive });

    res.json({
      success: true,
      message: `User account ${isActive ? 'activated' : 'suspended'} successfully`,
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', [
  body('username').exists().withMessage('Username is required'),
  body('password').exists().withMessage('Password is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { username, password } = req.body;

    // Find user by username or email
    const user = await User.findOne({
      where: {
        [Op.or]: [
          { username: username },
          { email: username }
        ]
      }
    });

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Invalid credentials' });
    }

    // Check if user is active
    if (!user.isActive) {
      return res.status(400).json({ success: false, message: 'Account is deactivated' });
    }

    // Update last login time
    await user.update({ lastLogin: new Date() });

    // Create JWT payload
    const payload = {
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      }
    };

    // Sign token
    jwt.sign(
      payload,
      process.env.JWT_SECRET || 'fallback_secret_key',
      { expiresIn: '24h' },
      (err, token) => {
        if (err) throw err;
        res.json({
          success: true,
          token,
          user: {
            id: user.id,
            uid: user.uid,
            username: user.username,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            phone: user.phone,
            isActive: user.isActive,
            lastLogin: user.lastLogin,
            privileges: user.privileges || {}
          }
        });
      }
    );
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/logout
// @desc    Logout user
// @access  Private
router.post('/logout', auth, (req, res) => {
  try {
    // In a real app, you might add the token to a blacklist here
    res.json({
      success: true,
      message: 'User logged out successfully'
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/password/change
// @desc    Change password (current user)
// @access  Private
router.post('/password/change', auth, [
  body('currentPassword').exists().withMessage('Current password is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const userId = req.user?.id;
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!ok) return res.status(400).json({ success: false, message: 'Current password is incorrect' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(req.body.newPassword, salt);
    await user.update({ passwordHash: hashedPassword });

    return res.json({ success: true, message: 'Password updated' });
  } catch (error) {
    console.error('Change password error:', error);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/password/forgot
// @desc    Request password reset token (returns token for local deployments)
// @access  Public
router.post('/password/forgot', [
  body('usernameOrEmail').exists().withMessage('Username or email is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const key = `${req.ip || 'ip'}:${String(req.body.usernameOrEmail || '').toLowerCase()}`;
    if (isThrottled(`forgot:${key}`, 60_000, 5)) {
      return res.status(429).json({ success: false, message: 'Too many requests. Try again later.' });
    }

    const usernameOrEmail = String(req.body.usernameOrEmail || '').trim();
    const user = await User.findOne({
      where: { [Op.or]: [{ username: usernameOrEmail }, { email: usernameOrEmail }] }
    });

    // Always return ok to avoid user enumeration
    if (!user || !user.isActive) {
      return res.json({ success: true, message: 'If the account exists, a reset token was generated.' });
    }

    // Deprecated token-based reset: keep endpoint but do NOT return token anymore.
    const rawToken = makeRawToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await PasswordResetToken.create({ userId: user.id, tokenHash, expiresAt, requestIp: req.ip || null });
    return res.json({ success: true, message: 'Use OTP reset instead.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/password/forgot-otp
// @desc    Request OTP for password reset (requires phone match)
// @access  Public
router.post('/password/forgot-otp', [
  body('usernameOrEmail').exists().withMessage('Username or email is required'),
  body('phone').exists().withMessage('Phone is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const usernameOrEmail = String(req.body.usernameOrEmail || '').trim();
    const phone = normalizePhone(req.body.phone);
    const key = `${req.ip || 'ip'}:${usernameOrEmail.toLowerCase()}:${phone}`;
    if (isThrottled(`otp:${key}`, 60_000, 5)) {
      return res.status(429).json({ success: false, message: 'Too many requests. Try again later.' });
    }

    const user = await User.findOne({
      where: { [Op.or]: [{ username: usernameOrEmail }, { email: usernameOrEmail }] }
    });

    // Always return ok to avoid user enumeration
    if (!user || !user.isActive) {
      return res.json({ success: true, message: 'If the account exists, an OTP was sent.' });
    }

    const userPhone = normalizePhone(user.phone);
    if (!userPhone || userPhone !== phone) {
      return res.json({ success: true, message: 'If the account exists, an OTP was sent.' });
    }

    const otp = makeOtp6();
    const otpHash = hashToken(`${user.id}:${otp}`);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
    await PasswordResetOtp.create({ userId: user.id, otpHash, expiresAt, requestIp: req.ip || null });

    // Delivery integration placeholder:
    // - Hook SMS/WhatsApp gateway here.
    // Debug mode: return OTP only if explicitly enabled via env.
    const debugReturnOtp = String(process.env.DEBUG_RETURN_OTP || '').trim() === '1';
    return res.json({
      success: true,
      message: 'OTP generated.',
      ...(debugReturnOtp ? { otp } : {})
    });
  } catch (error) {
    console.error('Forgot OTP error:', error);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/password/reset-otp
// @desc    Reset password using OTP (requires phone match)
// @access  Public
router.post('/password/reset-otp', [
  body('usernameOrEmail').exists().withMessage('Username or email is required'),
  body('phone').exists().withMessage('Phone is required'),
  body('otp').isLength({ min: 4 }).withMessage('OTP is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const usernameOrEmail = String(req.body.usernameOrEmail || '').trim();
    const phone = normalizePhone(req.body.phone);
    const otp = String(req.body.otp || '').trim();

    const user = await User.findOne({
      where: { [Op.or]: [{ username: usernameOrEmail }, { email: usernameOrEmail }] }
    });
    if (!user || !user.isActive) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }
    const userPhone = normalizePhone(user.phone);
    if (!userPhone || userPhone !== phone) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    const otpHash = hashToken(`${user.id}:${otp}`);
    const row = await PasswordResetOtp.findOne({ where: { otpHash } });
    if (!row) return res.status(400).json({ success: false, message: 'Invalid OTP' });
    if (row.usedAt) return res.status(400).json({ success: false, message: 'OTP already used' });
    if (new Date(row.expiresAt).getTime() < Date.now()) return res.status(400).json({ success: false, message: 'OTP expired' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(req.body.newPassword, salt);
    await user.update({ passwordHash: hashedPassword });
    await row.update({ usedAt: new Date() });

    return res.json({ success: true, message: 'Password reset successful. You can login now.' });
  } catch (error) {
    console.error('Reset OTP error:', error);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

// @route   POST api/users/password/reset
// @desc    Reset password using reset token
// @access  Public
router.post('/password/reset', [
  body('resetToken').exists().withMessage('Reset token is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const rawToken = String(req.body.resetToken || '').trim();
    const tokenHash = hashToken(rawToken);

    const row = await PasswordResetToken.findOne({ where: { tokenHash } });
    if (!row) return res.status(400).json({ success: false, message: 'Invalid or expired token' });
    if (row.usedAt) return res.status(400).json({ success: false, message: 'Token already used' });
    if (new Date(row.expiresAt).getTime() < Date.now()) return res.status(400).json({ success: false, message: 'Invalid or expired token' });

    const user = await User.findByPk(row.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(req.body.newPassword, salt);
    await user.update({ passwordHash: hashedPassword });
    await row.update({ usedAt: new Date() });

    return res.json({ success: true, message: 'Password reset successful. You can login now.' });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ success: false, message: 'Server Error' });
  }
});

module.exports = router;