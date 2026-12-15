# Option A: Running Semgrep via Docker (Windows Host Backend)

This guide documents **Option A**, where the Node.js/Express backend runs directly on Windows (`npm run dev`), and Semgrep runs inside the official `semgrep/semgrep` Docker container whenever a scan is triggered.

---

## Why Option A?

- Semgrep CLI does not natively support Windows without WSL2 or Docker.
- With Option A, you do **not** need to containerize PostgreSQL, the backend, or the frontend.
- `backend/services/semgrepRunner.js` tries local `semgrep` first and automatically falls back to `docker run --rm` when `semgrep` is not installed on the host.

---

## Files Changed for Option A

| File | What Changed |
| :--- | :--- |
| `backend/services/semgrepRunner.js` | Added `execSemgrepDocker`, `SEMGREP_RUNNER` (`auto` \| `docker` \| `local`) and `SEMGREP_DOCKER_IMAGE` support, automatic fallback on `ENOENT`, and `containerRoot` (`/src`) path normalization in `normalizeRelativePath` and `parseSemgrepOutput`. |
| `.env.example` | Added `SEMGREP_RUNNER=auto` and `SEMGREP_DOCKER_IMAGE=semgrep/semgrep`. |
| `backend/tests/phase2.test.js` | Added unit test coverage for `normalizeRelativePath('C:\\tmp\\extract', '/src/app/index.js', '/src')` returning `'app/index.js'`. |

---

## Step-by-Step Setup & Commands (PowerShell)

### 1. Verify Docker Desktop is Installed and Running

Open **Docker Desktop** and wait until it is running, then check in PowerShell from the project root:

```powershell
docker --version
docker info --format "{{.ServerVersion}}"
```

If `docker info` fails with a daemon/pipe error, start Docker Desktop and retry.

### 2. Pull and Verify the Semgrep Image

Pull the official Semgrep image once so scans do not time out downloading it during an upload:

```powershell
docker pull semgrep/semgrep
docker run --rm semgrep/semgrep semgrep --version
```

### 3. Test a Manual Scan on `sample-vulnerable-app/`

Run Semgrep in Docker against the sample project to verify volume mounting and JSON output:

```powershell
docker run --rm -v "${PWD}\sample-vulnerable-app:/src" semgrep/semgrep semgrep --config p/javascript --config p/nodejs --config p/security-audit --json /src
```

You should see JSON output with findings using container paths such as `"/src/server.js"`.

### 4. Configure Environment Variables

In your `.env` file (copied from `.env.example`), the relevant settings are:

```env
SCAN_TIMEOUT_MS=120000
SEMGREP_RUNNER=auto
SEMGREP_DOCKER_IMAGE=semgrep/semgrep
```

- `SEMGREP_RUNNER=auto` (default): Uses local `semgrep` if available in `PATH`, otherwise falls back to Docker.
- `SEMGREP_RUNNER=docker`: Always uses Docker.
- `SEMGREP_RUNNER=local`: Only uses local `semgrep` (throws if not installed).

### 5. Verify Backend Tests and `runSemgrep`

Run the backend test suite:

```powershell
Push-Location backend
npm test
Pop-Location
```

Test `runSemgrep` directly against `sample-vulnerable-app/`:

```powershell
node -e "import('./backend/services/semgrepRunner.js').then(m => m.runSemgrep('sample-vulnerable-app')).then(r => console.log(JSON.stringify(r, null, 2)))"
```

Expected: Returns normalized findings with relative `file_path` (e.g. `"server.js"`), `line_number`, `severity`, and `±5` line `code_snippet`.

---

## How Path Normalization Works

When Docker mounts the temp extraction directory as `-v <extractDir>:/src`:

1. Semgrep inside the container reports `"path": "/src/server.js"`.
2. `parseSemgrepOutput(stdout, extractDir, { containerRoot: '/src' })` strips `/src/` via `normalizeRelativePath`, producing `"server.js"`.
3. `extractCodeSnippet` resolves `"server.js"` against `extractDir` on Windows to read the `±5` surrounding lines.

---

## Troubleshooting

- **`Docker CLI is not installed or not in PATH`**: Install Docker Desktop and restart your terminal.
- **`Semgrep Docker scan failed` / daemon error**: Make sure Docker Desktop is running before starting a scan.
- **Scan times out (`SCAN_TIMEOUT_MS`)**: Pre-pull `semgrep/semgrep` (`docker pull semgrep/semgrep`) or increase `SCAN_TIMEOUT_MS` in `.env`.
- **Per-scan container overhead**: Each scan starts a fresh `--rm` container (~2–4s overhead). For zero container-startup overhead, use **Option B** (running the backend itself inside Docker).
