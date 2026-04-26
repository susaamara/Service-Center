const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

// Keep server running on uncaught errors so proxy does not get ECONNREFUSED
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err.message || err);
});
process.on('unhandledRejection', (reason, p) => {
  console.error('Unhandled rejection at:', p, 'reason:', reason);
});

// Ensure uploads directory exists (prevents multer from failing on first upload)
try {
  fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
} catch (err) {
  console.warn('Could not create uploads directory:', err.message);
}

// Database connection
const { connectDB } = require('./config/database');
// Load models (associations run once in models/index.js)
require('./models');
// Import settings initialization
const { initializeDefaultSettings } = require('./utils/initializeSettings');
const { runScheduledBackupIfDue } = require('./utils/backupService');

const app = express();
const PORT = process.env.PORT || 5050;

// Database connection will be initialized before server start
// connectDB();

// Middleware – allow inline theme script in index.html via hash (CSP)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'sha256-LWbTpfOMce//ypiNGGNQMF1SxSddRdgvQcoCRZCsZ2c='"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "blob:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
}));
app.use(compression()); // Compress responses
app.use(cors()); // Enable cross-origin requests
app.use(express.json({ limit: '10mb' })); // Parse JSON request bodies
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded request bodies

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    // Generate unique filename
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

// Serve static files from uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Import routes
const userRoutes = require('./routes/userRoutes');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const saleRoutes = require('./routes/saleRoutes');
const reportRoutes = require('./routes/reportRoutes');
const settingRoutes = require('./routes/settingRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const grnRoutes = require('./routes/grnRoutes');
const batchRoutes = require('./routes/batchRoutes');
const stockAdjustmentRoutes = require('./routes/stockAdjustmentRoutes');
const returnRoutes = require('./routes/returnRoutes');
const dummyRoutes = require('./routes/dummyRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const warehouseRoutes = require('./routes/warehouseRoutes');
const unitRoutes = require('./routes/unitRoutes');
const customerRoutes = require('./routes/customerRoutes');
const printReceiptRoutes = require('./routes/printReceiptRoutes');
const backupRoutes = require('./routes/backupRoutes');
const quotationRoutes = require('./routes/quotationRoutes');
const vehicleTypeRoutes = require('./routes/vehicleTypeRoutes');

// API Routes
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/warehouses', warehouseRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/grns', grnRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api/stock-adjustments', stockAdjustmentRoutes);
app.use('/api/returns', returnRoutes);
app.use('/api/dummy-transactions', dummyRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/units', unitRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/vehicle-types', vehicleTypeRoutes);
app.use('/api/print-receipt', printReceiptRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/quotations', quotationRoutes);

// Health check endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    message: 'POS Server is running!',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

// 404 handler for API routes only
app.use(/^\/api\/.*/, (req, res) => {
  res.status(404).json({
    message: 'API Route not found'
  });
});

const clientBuildDir = path.join(__dirname, 'client', 'build');
const clientIndexHtml = path.join(clientBuildDir, 'index.html');
const clientBuildReady = fs.existsSync(clientIndexHtml);

if (clientBuildReady) {
  console.log(`[SPA] Serving React app from ${clientBuildDir}`);
  // Avoid stale main.*.js / main.*.css after `npm run build` (some proxies/aggressive caches keep old hashed files).
  app.use(
    express.static(clientBuildDir, {
      etag: true,
      lastModified: true,
      setHeaders(res, filePath) {
        if (/\.(html)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      },
    })
  );
  // React Router paths (/sales, /settings, …): express.static has no file → fall through → send index.html.
  // Do not use app.get('*') — path-to-regexp / Express versions may not match; "Cannot GET /sales" results.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }
    if (req.path.startsWith('/api')) {
      return next();
    }
    if (req.path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(clientIndexHtml, (err) => {
      if (err) next(err);
    });
  });
} else {
  console.warn(
    'No client build at client/build/index.html — run: cd client && npm run build\n' +
      'SPA routes will 404 until the build exists.'
  );
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }
    if (req.path.startsWith('/api') || req.path === '/') {
      return next();
    }
    res
      .status(404)
      .type('text')
      .send(
        `Cannot serve ${req.path}: client build missing.\n` +
          'From project root run: npm run build\n' +
          'Then restart the server (e.g. npm start).'
      );
  });
}

// Start server
// Start server with Socket.io
const http = require('http');
const { Server } = require('socket.io');

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Attach io to app for use in routes
app.set('socketio', io);

io.on('connection', (socket) => {
  console.log('Client connected to dashboard stream');
  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
});

const startServer = async () => {
  // Listen immediately so the server is up fast; then connect DB
  server.listen(PORT, async () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log('Socket.io initialized');
    try {
      await connectDB();
      console.log('Ready: database connected.');
      // Scheduled backup: run once soon after startup (setInterval waits 60s otherwise and can miss the slot), then every minute.
      const tickBackup = () => runScheduledBackupIfDue().catch((err) => console.error('Backup scheduler:', err.message));
      tickBackup();
      setInterval(tickBackup, 60 * 1000);
    } catch (error) {
      console.error('Failed to connect database:', error.message);
      console.error('Server stays up on port', PORT, '- fix DB and refresh. API calls may fail until DB is connected.');
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Stop the other process or set PORT in .env`);
    } else {
      console.error('Server error:', err);
    }
    process.exit(1);
  });
};

startServer();

module.exports = app;