#!/bin/bash
# ============================================
# POS Project - Host Setup Script
# Run this on the new host after copying project files
# Usage: chmod +x scripts/setup-host.sh && ./scripts/setup-host.sh
# ============================================

set -e
cd "$(dirname "$0")/.."
PROJECT_ROOT="$(pwd)"

echo "============================================"
echo "  POS Project - Host Setup"
echo "  Directory: $PROJECT_ROOT"
echo "============================================"

# 1. Check Node.js
if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js is not installed. Please install Node.js 18+ and try again."
    exit 1
fi
NODE_VERSION=$(node -v)
echo "[OK] Node.js: $NODE_VERSION"

# 2. Install root dependencies
echo ""
echo "[1/4] Installing server dependencies..."
npm install --production=false

# 3. Install client dependencies
echo ""
echo "[2/4] Installing client dependencies..."
cd client
npm install
cd "$PROJECT_ROOT"

# 4. Check .env
echo ""
echo "[3/4] Checking .env..."
if [ ! -f .env ]; then
    if [ -f .env.example ]; then
        cp .env.example .env
        echo "[WARN] .env was missing. Created from .env.example. Please edit .env with your DB and settings."
    else
        echo "[WARN] No .env file. Create one with: PORT, DB_HOST, DB_NAME, DB_USER, DB_PASSWORD, JWT_SECRET, etc."
    fi
else
    echo "[OK] .env exists"
fi

# 5. Build client
echo ""
echo "[4/4] Building client..."
cd client
npm run build
cd "$PROJECT_ROOT"

echo ""
echo "============================================"
echo "  Setup complete."
echo "============================================"
echo ""
echo "Next steps:"
echo "  1. Edit .env with correct database and server settings"
echo "  2. (Optional) Fresh DB:  npm run fresh-db"
echo "  3. Start server:         npm start"
echo "  4. Or dev mode:          npm run both"
echo ""
echo "Production (serve built client):  npm start  (server serves client/build)"
echo ""
