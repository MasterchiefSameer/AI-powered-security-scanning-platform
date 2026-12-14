# CodeGuard — AI-Powered Code Security Scanning Platform

CodeGuard lets developers upload Node.js projects as `.zip` archives, scan them asynchronously with Semgrep, store findings in PostgreSQL, and review AI-generated vulnerability explanations and code fixes in a Next.js dashboard.

## Prerequisites

- **Node.js** 20+ and **npm**
- **PostgreSQL** 15+ (local install or Docker)
- **Semgrep CLI** (`semgrep --version` must work in your `PATH`)
- A **Gemini API key** (`GEMINI_API_KEY`) or **OpenRouter API key** (`OPENROUTER_API_KEY`) for AI explanations and fixes

## Environment Setup

Copy `.env.example` to `.env` in the repository root and fill in your values:

```powershell
Copy-Item .env.example .env
```

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `5000` | Express API port |
| `NODE_ENV` | `development` | Environment mode (`production` hides internal 500 details) |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/security_scanner` | PostgreSQL connection string used by `backend/db/index.js` |
| `GEMINI_API_KEY` | *(empty)* | Google Gemini API key (preferred if set) |
| `OPENROUTER_API_KEY` | *(empty)* | OpenRouter API key (used if `GEMINI_API_KEY` is empty) |
| `AI_MODEL` | `gemini-2.5-flash` (Gemini) / `meta-llama/llama-3.3-70b-instruct:free` (OpenRouter) | Override model name |
| `MAX_UPLOAD_MB` | `25` | Max `.zip` upload size in megabytes |
| `SCAN_TIMEOUT_MS` | `120000` | Semgrep subprocess timeout in milliseconds |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` | Express API base URL read by the Next.js frontend |

## Running Commands

### 1. Start PostgreSQL and Apply the Schema

If you are using Docker:

```powershell
docker run -d --name security-scanner-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=security_scanner -p 5432:5432 postgres:16
```

Install backend dependencies and apply `backend/db/schema.sql`:

```powershell
cd backend
npm install
npm run db:init
```

*(Alternatively, with `psql`: `psql "$env:DATABASE_URL" -f backend/db/schema.sql`.)*

### 2. Start the Backend API

From `backend/`:

```powershell
npm run dev
```

For production mode without auto-reload:

```powershell
npm start
```

Verify the API and database connection at `http://localhost:5000/api/health` (`{"status":"ok","db":"connected"}`).

### 3. Start the Frontend Dashboard

In a second terminal, from `frontend/`:

```powershell
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

For a production build:

```powershell
npm run build
npm start
```

### 4. Run Tests and Linting

Backend unit and integration tests (`node --test`):

```powershell
cd backend
npm test
```

Frontend ESLint and production build check:

```powershell
cd frontend
npm run lint
npm run build
```

## Try the Sample Vulnerable App

The repository includes `sample-vulnerable-app/` and a pre-packaged `sample-vulnerable-app.zip` containing intentional SQL injection, command injection (`child_process.exec`), and hardcoded credentials (`STRIPE_API_KEY`, `JWT_SECRET`, and a `postgres://` URL):

1. Open `http://localhost:3000/projects`.
2. Create a project and open it.
3. Upload `sample-vulnerable-app.zip` and click **Upload & Scan**.
4. Wait for the scan on `/scans/[id]` to move from `Pending` → `Running` → `Completed`.
5. Click any finding row to inspect the `±5` line snippet, change triage status (`Open` / `Resolved` / `Ignored`), and click **Generate AI Explanation & Fix** to view the side-by-side Before/After diff.

## REST API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Check API and PostgreSQL connectivity |
| `POST` | `/api/projects` | Create a project (`name`, `description`) |
| `GET` | `/api/projects` | List all projects with scan counts |
| `GET` | `/api/projects/:id` | Get project details and scan history |
| `POST` | `/api/projects/:id/scans` | Upload `.zip` archive (`file`) and queue async Semgrep scan (`202 Accepted`) |
| `GET` | `/api/scans/:id` | Poll scan status (`Pending`, `Running`, `Completed`, `Failed`) |
| `GET` | `/api/scans/:id/findings` | List findings for a scan (optional `?severity=` and `?status=`) |
| `PATCH` | `/api/findings/:id` | Update finding triage status (`Open`, `Resolved`, `Ignored`) |
| `GET` | `/api/findings/:id/ai` | Fetch cached AI insight if present |
| `POST` | `/api/findings/:id/ai/explain` | Generate (or return cached) AI explanation and fix |
| `POST` | `/api/findings/:id/ai/fix` | Generate (or return cached) AI fix and rationale |
| `GET` | `/api/dashboard/stats` | Aggregate totals, severity counts, recent scans, and recent findings |
