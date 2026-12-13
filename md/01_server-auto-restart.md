# Server Auto-Restart on Code Changes

How automatic reload/restart works for both the **Express backend** and **Next.js frontend** during local development.

---

## 1. Express Backend (`backend/`)

Add a `"dev"` script to `backend/package.json`:

### Option A: Built-in `node --watch` (Recommended — Node 18.11+ / 20+, zero extra packages)
```json
{
  "scripts": {
    "dev": "node --watch server.js",
    "start": "node server.js"
  }
}
```

### Option B: `nodemon` (if you want custom ignore rules)
```bash
npm install -D nodemon
```
```json
{
  "scripts": {
    "dev": "nodemon server.js",
    "start": "node server.js"
  }
}
```

> **Important tip for this project:** Always extract uploaded `.zip` files into `os.tmpdir()` (outside `backend/`). If you extract them inside `backend/`, file watchers (`node --watch` or `nodemon`) will detect the extracted files and restart your server mid-scan.

---

## 2. Next.js Frontend (`frontend/`)

* **`npm run dev`** (`next dev`) includes **Fast Refresh** out of the box—saving any `.jsx` file updates the UI in the browser automatically without restarting the server.

---

## 3. Environment Variables (`.env`)

* If you edit `.env` in either `backend/` or `frontend/`, stop the dev server (`Ctrl + C`) and run `npm run dev` again so the new environment variables are loaded.
