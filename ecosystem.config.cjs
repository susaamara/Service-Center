/**
 * PM2 process definition for production.
 * Keep config minimal and environment-driven via .env.
 */
module.exports = {
  apps: [
    {
      name: 'pos-server',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '450M',
      env: {
        NODE_ENV: 'production',
        PORT: process.env.PORT || 5050,
      },
    },
  ],
};

