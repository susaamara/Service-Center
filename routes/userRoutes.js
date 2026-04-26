const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

// @route   GET api/users
// @desc    Get all users
// @access  Private (Manager/Admin only)
router.get('/', async (req, res) => {
  try {
    const { role } = req.query;

    let whereClause = {};
    if (role) {
      whereClause.role = role;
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
router.get('/:id', async (req, res) => {
  try {
    const user = await User.findByPk(parseInt(req.params.id));

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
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
router.post('/register', [
  body('uid').trim().isAlphanumeric().isLength({ min: 6, max: 50 }).withMessage('UID must be 6-50 alphanumeric characters'),
  body('username').trim().isLength({ min: 3 }).withMessage('Username must be at least 3 characters'),
  body('email').isEmail().withMessage('Please include a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required'),
  body('role').isIn(['cashier', 'manager', 'admin']).withMessage('Role must be cashier, manager, or admin')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { uid, username, email, password, firstName, lastName, role } = req.body;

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
router.put('/:id', [
  body('username').optional().trim().isLength({ min: 3 }).withMessage('Username must be at least 3 characters'),
  body('email').optional().isEmail().withMessage('Please include a valid email'),
  body('firstName').optional().trim().notEmpty().withMessage('First name cannot be empty'),
  body('lastName').optional().trim().notEmpty().withMessage('Last name cannot be empty'),
  body('role').optional().isIn(['cashier', 'manager', 'admin']).withMessage('Role must be cashier, manager, or admin'),
  body('phone').optional().isMobilePhone().withMessage('Please provide a valid phone number'),
  body('privileges').optional().custom((v) => v == null || (typeof v === 'object' && !Array.isArray(v))).withMessage('privileges must be an object')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const userId = parseInt(req.params.id);
    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Prepare update fields
    const updateFields = {};

    // Only update fields that are provided in the request
    if (req.body.username) updateFields.username = req.body.username;
    if (req.body.email) updateFields.email = req.body.email;
    if (req.body.firstName) updateFields.firstName = req.body.firstName;
    if (req.body.lastName) updateFields.lastName = req.body.lastName;
    if (req.body.role) updateFields.role = req.body.role;
    if (req.body.phone) updateFields.phone = req.body.phone;
    if (req.body.isActive !== undefined) updateFields.isActive = req.body.isActive;
    if (req.body.privileges !== undefined) updateFields.privileges = { ...(user.privileges || {}), ...req.body.privileges };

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
router.delete('/:id', async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Don't allow deletion of admin users (in a real app, you'd have more complex logic)
    if (user.role === 'admin') {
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
router.put('/:id/status', async (req, res) => {
  try {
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
router.post('/logout', (req, res) => {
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

module.exports = router;