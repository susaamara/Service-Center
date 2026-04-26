#!/bin/bash
# e-prasanka POS – AWS EC2 (Ubuntu) one-time setup
# Run this script on a fresh Ubuntu 22.04 EC2 after cloning the repo.
# Usage: cd /path/to/prasanka && bash scripts/aws-setup-ubuntu.sh

set -e

echo "=== e-prasanka AWS Setup (Ubuntu) ==="

# 1) Node.js 20
if ! command -v node &>/dev/null; then
  echo "Installing Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "Node: $(node -v)"

# 2) PostgreSQL
if ! command -v psql &>/dev/null; then
  echo "Installing PostgreSQL..."
  sudo apt-get update
  sudo apt-get install -y postgresql postgresql-contrib
  sudo systemctl start postgresql
  sudo systemctl enable postgresql
fi

# 3) Create DB and user (change password in .env to match)
DB_PASS="${DB_PASSWORD:-newpos_secret_change_me}"
sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='newpos'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE USER newpos WITH PASSWORD '$DB_PASS';"
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='newpos'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE DATABASE newpos OWNER newpos;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE newpos TO newpos;" 2>/dev/null || true
echo "PostgreSQL: database 'newpos' ready."

# 4) .env
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s/yourpassword/$DB_PASS/" .env
  sed -i "s/^# NODE_ENV/NODE_ENV=production/" .env
  echo "Created .env (edit DB_PASSWORD and PORT if needed)."
else
  echo ".env already exists."
fi

# 5) Dependencies and build
npm ci 2>/dev/null || npm install
cd client && npm ci 2>/dev/null || npm install && npm run build && cd ..
echo "Client built."

# 6) PM2
if ! command -v pm2 &>/dev/null; then
  sudo npm install -g pm2
fi
pm2 delete e-prasanka 2>/dev/null || true
pm2 start server.js --name e-prasanka
pm2 save
echo "PM2 started 'e-prasanka'. Run: pm2 startup (and run the command it prints)."
echo "=== Done. App should be on port 5050. Open Security Group for 5050 and visit http://YOUR_EC2_IP:5050 ==="
