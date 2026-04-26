# Start the POS (avoid Proxy error ECONNREFUSED)

**Proxy error: Could not proxy request /api/warehouses (or /api/suppliers, etc.) to http://localhost:5050 (ECONNREFUSED)** means the **backend server is not running**. The React app (port 3000) sends API requests to the backend (port 5050); if nothing is listening on 5050, you get ECONNREFUSED.

## Fix: start the backend, then the client

### Option A – From project root (recommended)

```bash
# Terminal 1: start backend (must stay running)
npm run server
```

Wait until you see: `Server is running on port 5050` and `Ready: database connected.`

```bash
# Terminal 2: start React app
npm run client-only
```

Then open http://localhost:3000. API calls will proxy to 5050 and work.

### Option B – One command (root)

```bash
npm run both
```

This starts backend and client together (two processes in one terminal).

### Option C – Separate terminals

**Terminal 1 (backend):**
```bash
cd e:\prasanka
node server.js
```
(or `npm run dev` for nodemon)

**Terminal 2 (client):**
```bash
cd e:\prasanka\client
npm start
```

---

## If the backend won’t start

- **“Database connection failed”** → See [SETUP.md](SETUP.md): create `.env` from `.env.example`, set `DB_PASSWORD`, and ensure PostgreSQL is running.
- **“Port 5050 already in use”** → Another app is using 5050. Stop it or set `PORT=5052` in `.env` and change `client/package.json` → `"proxy": "http://localhost:5052"`, then restart the client.

After the backend is running on the same port as the proxy, Warehouses, Suppliers, and other API calls will work.
