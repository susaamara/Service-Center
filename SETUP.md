# Setup – Database & Proxy

## 1. Database connection failed

The server exits if it cannot connect to PostgreSQL. Fix it as follows.

### Create `.env`

```bash
# From project root (e.g. e:\prasanka)
copy .env.example .env
```

Edit `.env` and set at least:

- **DB_PASSWORD** – your PostgreSQL password for the user in `DB_USERNAME`.
- Optionally **DB_HOST**, **DB_PORT**, **DB_NAME**, **DB_USERNAME** if different from the example.

### Ensure PostgreSQL is running

- **Windows:** Start the "PostgreSQL" service or run `pg_ctl start`.
- **Mac/Linux:** `sudo service postgresql start` or `brew services start postgresql`.
- Check that the server is listening on the port in `.env` (default **5432**).

### Check the connection

When the server fails, it prints the connection it tried, for example:

`Trying to connect to: postgresql://postgres@localhost:5432/newpos`

- Confirm **host**, **port**, **database name**, and **user** match your PostgreSQL setup.
- Ensure the user can log in with the password in `DB_PASSWORD`.

---

## 2. Proxy error (ECONNREFUSED / ECONNRESET)

The React app (e.g. port 3000) proxies API calls to the backend. If the backend is not running or uses a different port, you get **Proxy error: Could not proxy request ... to http://localhost:5052/** (or 5050).

### Fix

1. **Start the backend**  
   Database must connect successfully so the server stays running (see above).

2. **Match proxy and server port**  
   In **`client/package.json`**, the `"proxy"` value must match the port the server uses.

   - If your `.env` has **PORT=5050** (or no PORT), use:
     ```json
     "proxy": "http://localhost:5050"
     ```
   - If your `.env` has **PORT=5052**, use:
     ```json
     "proxy": "http://localhost:5052"
     ```

3. **Restart the client**  
   After changing `proxy`, restart the React dev server (`npm start` in `client/`).

---

## Quick checklist

- [ ] `.env` exists (copy from `.env.example`) and **DB_PASSWORD** is correct.
- [ ] PostgreSQL is running and reachable on **DB_PORT** (default 5432).
- [ ] Backend starts without "database connection failed" and listens on **PORT** (e.g. 5050 or 5052).
- [ ] `client/package.json` → `"proxy"` points to `http://localhost:<PORT>`.
- [ ] React app restarted after any proxy change.
