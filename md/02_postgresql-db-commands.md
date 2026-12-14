# PostgreSQL Database Setup & Commands

Reference commands for initializing, updating, and verifying the PostgreSQL database locally (Windows) and for cloud deployment (e.g., NeonDB).

---

## 1. Initial Local Setup (One-Time)

**When required:** First time setting up PostgreSQL on a new machine, or after creating a fresh PostgreSQL installation.

### Step 1: Create the database
```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -c "CREATE DATABASE security_scanner;"
```
- Connects as the `postgres` superuser (prompts for your installation password).
- Creates an empty database named `security_scanner`.

### Step 2: Create the tables (`schema.sql`)
```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d security_scanner -f "f:\Web_D\Projects\AI-powered Security Scanning Platform\backend\db\schema.sql"
```
- Connects to `security_scanner` and executes `backend/db/schema.sql`.
- Creates `projects`, `scans`, `findings`, and `ai_insights` tables along with their indexes.

---

## 2. Re-Apply Schema After Updates

**When required:** Whenever `backend/db/schema.sql` is modified (for example, adding a new table or index).

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d security_scanner -f "f:\Web_D\Projects\AI-powered Security Scanning Platform\backend\db\schema.sql"
```
> Safe to re-run for `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` statements.

---

## 3. Verify Database & Connection

**When required:** When troubleshooting DB connection issues or confirming tables were created.

### List all tables in `security_scanner`
```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d security_scanner -c "\dt"
```

### Check backend health endpoint
Start the backend (`npm run dev` inside `backend/`) and open:
- `http://localhost:5000/api/health` → expected: `{"status":"ok","db":"connected"}`

---

## 4. Deployment / Cloud DB (e.g., NeonDB)

**When required:** Once when deploying to a cloud PostgreSQL provider (Neon, Supabase, Render, etc.).

1. Set `DATABASE_URL` in your hosting platform's environment variables:
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@HOST/DB_NAME?sslmode=require
   ```
2. Apply `backend/db/schema.sql` to the cloud database (either via the provider's web **SQL Editor** or using `psql`):
   ```powershell
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" "YOUR_CLOUD_DATABASE_URL" -f "f:\Web_D\Projects\AI-powered Security Scanning Platform\backend\db\schema.sql"
   ```
