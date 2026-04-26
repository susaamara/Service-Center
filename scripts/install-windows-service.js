/**
 * Install POS server as a Windows service (starts automatically at Windows startup).
 * Run as Administrator: npm run service:install
 *
 * Before running:
 * 1. Build the client so the service serves the latest UI: npm run build
 * 2. Ensure .env has PORT=5050 (or your desired port)
 *
 * After you update the app (code or client):
 * - If you changed the client (React/frontend): run npm run build
 * - Then restart the service so it uses the new code: Services.msc → POS-Server → Restart
 *   Or from an elevated cmd: sc stop POS-Server && sc start POS-Server
 */

const path = require('path');

// Use absolute path - required by node-windows when the service runs
const projectRoot = path.resolve(__dirname, '..');
const serverScript = path.join(projectRoot, 'server.js');

let Service;
try {
  Service = require('node-windows').Service;
} catch (e) {
  console.error('node-windows is not installed. Run: npm install node-windows --save-dev');
  process.exit(1);
}

const svc = new Service({
  name: 'POS-Server',
  description: 'softimage pos server- Backend server (port 5050)',
  script: serverScript,
  nodeOptions: [],
  workingDirectory: projectRoot,
  allowServiceLogon: false,
});

svc.on('install', function () {
  console.log('Service installed. Starting...');
  svc.start();
});

svc.on('start', function () {
  console.log('POS-Server service is running.');
});

svc.on('alreadyinstalled', function () {
  console.log('Service is already installed. Use "npm run service:uninstall" first to remove it.');
});

svc.on('error', function (err) {
  console.error('Service error:', err);
});

console.log('Installing POS-Server as Windows service...');
console.log('Script:', serverScript);
console.log('Working directory:', projectRoot);
console.log('');
console.log('Tip: If the app shows an old version after install:');
console.log('  1. Run "npm run build" to build the latest client.');
console.log('  2. Restart the service (Services.msc -> POS-Server -> Restart).');
console.log('');
svc.install();
