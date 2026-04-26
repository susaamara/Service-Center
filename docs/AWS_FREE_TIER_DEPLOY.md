# AWS Free Tier deploy (EC2) — POS (Node + React + Postgres)

This project runs as:

- **Backend**: Node/Express `server.js` (serves API + serves built React from `client/build`)
- **Frontend**: React build served by the same Node server
- **DB**: PostgreSQL (Sequelize)

This guide deploys everything on **one Free Tier EC2** instance (simplest + cheapest).

---

## 0) What you will get

- Public site: `http://<EC2_PUBLIC_IP>/` (or your domain)
- Node app: running on `localhost:5050` via **PM2**
- Nginx: reverse proxy `:80` → `:5050`
- PostgreSQL: running locally on the same EC2
- App configuration: in `/opt/pos/.env`

---

## 1) Create EC2 (Free Tier)

In AWS Console:

- **EC2 → Launch instance**
- **Name**: `pos-free-tier`
- **AMI**: Ubuntu 22.04 LTS (works well)
- **Instance type**: `t2.micro` (Free Tier eligible)
- **Key pair**: create/download `.pem`
- **Storage**: 16–30 GB gp3 is typical (Free Tier is limited; keep it small)
- **Security group inbound rules**:
  - HTTP `80` from `0.0.0.0/0`
  - HTTPS `443` from `0.0.0.0/0` (only if you later add SSL)
  - SSH `22` from **your IP only** (recommended)

SSH in (Windows PowerShell example):

```bash
ssh -i "path/to/key.pem" ubuntu@<EC2_PUBLIC_IP>
```

---

## 2) Install system packages

On EC2:

```bash
sudo apt-get update
sudo apt-get install -y nginx git build-essential
```

Install Node (LTS 20) and PM2:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm i -g pm2
```

Install PostgreSQL:

```bash
sudo apt-get install -y postgresql postgresql-contrib
sudo systemctl enable --now postgresql
```

---

## 3) Create a database/user for the app

Create DB + user (replace values as you like):

```bash
sudo -u postgres psql <<'SQL'
CREATE DATABASE newpos;
CREATE USER newpos_user WITH ENCRYPTED PASSWORD 'CHANGE_ME_STRONG_PASSWORD';
GRANT ALL PRIVILEGES ON DATABASE newpos TO newpos_user;
SQL
```

---

## 4) Upload the app to `/opt/pos`

Option A (recommended): **Git clone**

```bash
sudo mkdir -p /opt/pos
sudo chown -R ubuntu:ubuntu /opt/pos
cd /opt/pos
git clone <YOUR_REPO_URL> .
```

Option B: zip upload (use scp / WinSCP) and unzip into `/opt/pos`.

---

## 5) Create production `.env`

On EC2:

```bash
cd /opt/pos
cp .env.example .env
nano .env
```

Minimum production values:

```ini
NODE_ENV=production
PORT=5050

DB_HOST=localhost
DB_PORT=5432
DB_NAME=newpos
DB_USERNAME=newpos_user
DB_PASSWORD=CHANGE_ME_STRONG_PASSWORD

DEFAULT_ADMIN_USERNAME=admin
DEFAULT_ADMIN_PASSWORD=CHANGE_ME_NOW
```

---

## 6) Install dependencies and build the client

```bash
cd /opt/pos
npm ci
cd client
npm ci
npm run build
cd /opt/pos
```

Notes:
- `server.js` automatically serves `client/build` when it exists.

---

## 7) Run the server with PM2

From `/opt/pos`:

```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup systemd -u ubuntu --hp /home/ubuntu
```

Check:

```bash
pm2 status
pm2 logs pos-server --lines 200
```

At this point the app should respond on:

- `http://localhost:5050/` (on the EC2 box)

---

## 8) Configure Nginx (public :80 → node :5050)

Create Nginx site:

```bash
sudo tee /etc/nginx/sites-available/pos <<'NGINX'
server {
    listen 80;
    server_name _;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:5050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINX
```

Enable it:

```bash
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -s /etc/nginx/sites-available/pos /etc/nginx/sites-enabled/pos
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx
```

Now visit:

- `http://<EC2_PUBLIC_IP>/`

---

## 9) Local run (Windows)

From project root:

```bash
copy .env.example .env
```

Edit `.env` (set DB password, etc).

Then:

```bash
npm install
npm run server
```

In a second terminal:

```bash
npm run client-only
```

Frontend: `http://localhost:3000`  
API: proxied to `http://localhost:5050`

---

## 10) “Local + Cloud” pattern (recommended)

If you want the same codebase to run:

- **Locally**: your Windows PostgreSQL (or Docker) + `npm run both`
- **Cloud**: EC2 Postgres + PM2 + Nginx

Keep it consistent by only changing `.env` values per environment.

---

## Troubleshooting

### Backend starts but API fails
- Check PM2 logs: `pm2 logs pos-server --lines 200`
- Confirm DB connectivity (on EC2): `sudo -u postgres psql -d newpos -c 'select 1'`

### Proxy / SPA route 404 on cloud
- Ensure you ran `npm run build` inside `client/`
- Ensure `client/build/index.html` exists on EC2

### Port blocked
- Ensure EC2 security group allows inbound `80`
- Ensure Nginx is running: `sudo systemctl status nginx`

