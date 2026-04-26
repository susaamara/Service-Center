/**
 * Remove POS server from Windows services.
 * Run as Administrator: node scripts/uninstall-windows-service.js
 */

let Service;
try {
  Service = require('node-windows').Service;
} catch (e) {
  console.error('node-windows is not installed. Run: npm install node-windows --save-dev');
  process.exit(1);
}

const path = require('path');
const projectRoot = path.resolve(__dirname, '..');
const serverScript = path.join(projectRoot, 'server.js');

const svc = new Service({
  name: 'POS-Server',
  script: serverScript,
});

svc.on('uninstall', function () {
  console.log('POS-Server service has been uninstalled.');
});

svc.on('error', function (err) {
  console.error('Error:', err);
});

console.log('Uninstalling POS-Server Windows service...');
svc.uninstall();
