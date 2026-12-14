# Commands Reference

All commands for running, testing, and verifying the **AI-Powered Code Security Scanning Platform** on Windows (PowerShell).

---

## 1. Prerequisites Check

```powershell
node -v             # Verify Node.js (v18.11+ or v20+ recommended)
npm -v              # Verify npm
psql --version      # Verify PostgreSQL CLI
semgrep --version   # Verify Semgrep CLI is installed
```

---

## 2. Database Commands (PostgreSQL)

```powershell
# Create the database (run once)
createdb -U postgres security_scanner

# Apply schema from project root
psql "$env:DATABASE_URL" -f backend/db/schema.sql
# Or without env var:
psql -U postgres -d security_scanner -f backend/db/schema.sql

# Open interactive PostgreSQL shell
psql -U postgres -d security_scanner
```

Inside `psql`:
```sql
\dt                          -- List all tables (projects, scans, findings, ai_insights)
SELECT * FROM projects;      -- Inspect projects
SELECT * FROM scans;         -- Inspect scan statuses
\q                           -- Quit psql
```

---

## 3. Backend Commands (`backend/`)

Run from `backend/`:

```powershell
# Install dependencies
npm install

# Start backend with auto-restart (development)
npm run dev                  # runs: node --watch server.js

# Start backend without auto-restart (single run)
npm start                    # runs: node server.js

# Run a specific JS file directly
node server.js
node --watch server.js

# Run all backend tests (Phase 5+)
npm test                     # runs: node --test

# Run a single test file
node --test tests/zipExtractor.test.js
```

---

## 4. Frontend Commands (`frontend/`)

Run from `frontend/`:

```powershell
# Install dependencies
npm install

# Start Next.js dev server (http://localhost:3000)
npm run dev

# Lint .jsx / .js files
npm run lint

# Build for production (checks for compile/import errors)
npm run build

# Start production Next.js server (after npm run build)
npm start
```

---

## 5. Start Both Backend & Frontend Together

Open **two terminals** from the project root:

**Terminal 1 (Backend — Port 5000 / 4000):**
```powershell
cd backend; npm run dev
```

**Terminal 2 (Frontend — Port 3000):**
```powershell
cd frontend; npm run dev
```

*(Optional)* Start both in separate PowerShell windows with one command from the project root:
```powershell
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd backend; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd frontend; npm run dev"
```

---

## 6. Semgrep Manual Test Command

Test Semgrep directly on `sample-vulnerable-app/` from the project root:

```powershell
semgrep --config p/javascript --config p/nodejs --config p/security-audit --json sample-vulnerable-app/
```

---

## 7. Phase-by-Phase Verification Commands

### After Phase 1 (Setup & Database)
```powershell
psql "$env:DATABASE_URL" -f backend/db/schema.sql
psql "$env:DATABASE_URL" -c "\dt"
```

### After Phase 2 (Express API + ZIP + Semgrep)
```powershell
# Health / Projects check
Invoke-RestMethod -Uri "http://localhost:5000/api/projects" -Method GET

# Create a project
Invoke-RestMethod -Uri "http://localhost:5000/api/projects" -Method POST -ContentType "application/json" -Body '{"name":"Demo App","description":"Test scan"}'

# Dashboard stats
Invoke-RestMethod -Uri "http://localhost:5000/api/dashboard/stats" -Method GET
```

### After Phase 3 (AI Enrichment)
```powershell
# Trigger AI explanation for finding #1
Invoke-RestMethod -Uri "http://localhost:5000/api/findings/1/ai/explain" -Method POST

# Fetch cached AI insight for finding #1
Invoke-RestMethod -Uri "http://localhost:5000/api/findings/1/ai" -Method GET
```

### After Phase 4 (Next.js Frontend)
```powershell
cd frontend
npm run lint
npm run build
```

### After Phase 5 (Testing & E2E)
```powershell
cd backend
npm test
```

### After Phase 6 (Final Pre-Submission Check)
```powershell
cd backend; npm test
cd ..\frontend; npm run lint; npm run build
```
