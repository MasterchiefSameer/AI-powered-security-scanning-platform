# AI-Powered Code Security Scanning Platform

Web platform where developers upload Node.js projects as `.zip` archives, scan them asynchronously with Semgrep, store findings in PostgreSQL, and review AI-generated vulnerability explanations and code fixes in a Next.js dashboard.

This file is the project's memory: it holds every decision that is still true. Plans in `prompts/` are history.

## Commands

~~~bash
# Backend (run from backend/)
npm install                 # install backend dependencies
npm run dev                 # start Express API with auto-reload
npm test                    # run backend unit & API tests

# Frontend (run from frontend/)
npm install                 # install frontend dependencies
npm run dev                 # start Next.js dev server
npm run lint                # lint .jsx/.js files
npm run build               # verify production build compiles cleanly

# Database & Security Engine
psql "$DATABASE_URL" -f backend/db/schema.sql   # apply PostgreSQL schema
semgrep --version                               # verify Semgrep CLI is installed
~~~

## Stack & Conventions

- **Frontend:** Next.js (App Router) using **`.jsx` / `.js` only** — never create `.tsx` or `.ts` files.
- **Backend:** Node.js + Express.js using **`.js`** (ESM `"type": "module"`).
- **Database:** PostgreSQL via `pg` pool (`backend/db/index.js`) and raw SQL in `backend/db/schema.sql`.
- **Validation:** `zod` for request payloads and structured LLM JSON responses.
- **UI:** Tailwind CSS with clean loading, error, and empty states on every data-fetching view.

## Workspace Layout

Update this tree as phases add or restructure folders/files.

~~~text
/
├── backend/
│   ├── db/                 # schema.sql + pg pool (index.js)
│   ├── routes/             # Express route handlers
│   ├── services/           # zipExtractor, semgrepRunner, secretRedactor, aiService
│   ├── middleware/         # upload & error middleware
│   ├── tests/              # unit & API integration tests
│   ├── server.js
│   └── package.json
├── frontend/
│   ├── src/app/            # Next.js App Router pages (.jsx)
│   ├── src/components/     # UI components (.jsx)
│   ├── src/lib/            # API client helpers (.js)
│   └── package.json
├── sample-vulnerable-app/  # Test Node.js project for E2E & demo
├── prompts/                # Phase plans & phase-prompts.md
├── .agents/skills/         # Project-specific agent skills
├── AGENTS.md
├── design.md
├── IMPLEMENTATION_PLAN.md
├── .env.example
└── README.md
~~~

## Who owns what

Each layer has one job. Ask before moving a responsibility to a different layer.

- **Auth:** Intentionally omitted for the 8–10 hr MVP (not in the assignment spec). Do not add login/users unless explicitly requested.
- **REST API & Async Worker:** Express (`backend/routes/`, `backend/services/`) owns HTTP endpoints, `.zip` validation, and background scan execution.
- **Database:** PostgreSQL (`backend/db/schema.sql`) is the single source of truth for `projects`, `scans`, `findings`, and cached `ai_insights`. Only `backend/` talks to PostgreSQL.
- **Security Engine:** Semgrep CLI (`p/javascript`, `p/nodejs`, `p/security-audit`) invoked via `child_process.execFile` with `--json` in `backend/services/semgrepRunner.js`.
- **AI Enrichment:** Gemini API (free tier) or OpenRouter (`:free` models) in `backend/services/aiService.js`, with `zod` schema validation and `ai_insights` caching.
- **Secret Redaction:** `backend/services/secretRedactor.js` masks credentials before any code leaves the server.
- **Frontend:** Next.js (`frontend/src/app/`, `frontend/src/components/`) owns UI, live scan polling (`2500ms` while `Pending`/`Running`), status triage, and before/after diff display.

## Rules

- Secret keys (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `DATABASE_URL`) never reach the frontend bundle (`NEXT_PUBLIC_`). Never commit `.env`; keep variable names without values in `.env.example`.
- **Zip-Slip guard:** Resolve every `.zip` entry path against the target temp dir and reject the archive if any path escapes it. Enforce upload size limits.
- **No command injection:** Never use `child_process.exec` with string interpolation. Always use `execFile("semgrep", [...args])` or `spawn`.
- **Non-blocking scans:** `POST /api/projects/:id/scans` returns `202 Accepted` immediately with a `Pending` scan and runs Semgrep asynchronously. Always delete temp extraction dirs in `finally`.
- **Minimal LLM context + redaction:** Send only `rule_id`, Semgrep message, relative `file_path`, and `±5` surrounding lines—never the whole project. Redact API keys, passwords, JWTs, and DB URLs with `[REDACTED]` first.
- **AI caching & resilience:** Check `ai_insights` before calling the LLM. An AI timeout, `429` rate limit, or malformed JSON must **never** fail the scan; return a clean `"AI unavailable, retry"` state.
- **Human-in-the-loop:** Never auto-modify uploaded source code. Label all AI explanations and fixes in the UI as AI-generated and requiring human review.
- Ask before adding a major dependency or changing `backend/db/schema.sql` once data exists. Whenever input is needed from the user, use the built-in question panel with 2–4 clear options (recommended first).

## How we build features

For a new phase or multi-file feature (small fixes skip this):

1. **Understand.** Read the relevant files, `design.md`, and matching skill in `.agents/skills/` (`semgrep-runner`, `ai-enrichment`, `nextjs-jsx-ui`).
2. **Ask.** If scope or behavior is unclear, batch questions into one round in the question panel.
3. **Plan.** Copy `prompts/TEMPLATE.md` to `prompts/NN-phase-name.md` and fill it in so a fresh session can execute it from this file + the plan alone.
4. **IMPORTANT: stop and wait.** Write no app code until the user approves the plan. Ask for approval in the question panel (approve, or request changes). If they request changes, update the plan in `prompts/` and ask again. On approval, set `Status: approved`.
5. **Build** step by step, checking each one. If a step turns out wrong, stop and explain instead of redesigning.
6. **Close out.**
   - Run the plan's Verification and give the report described under Reporting.
   - Add a short `## Result` to the plan in `prompts/` and set `Status: done`.
   - Update this file: put each lasting decision in the section it belongs to. Replace or remove rules that are no longer true instead of appending. Keep this file under 200-300 lines.
## Reporting

End every task that changes code with this report (omit empty sections):

- **Done:** one-line summary, then files changed and what changed in each.
- **Verified:** each check with ✅ or ❌ and actual command output/evidence. Never mark ✅ without running it.
- **You need to:** numbered actions only the user can take (env keys, starting PostgreSQL, installing Semgrep).
- **Test it yourself:** numbered steps to reproduce from a fresh start, ending with `Expected:`.
- **Notes:** defaults picked, trade-offs, or anything deferred.

## Checks

- `npm run lint` and `npm run build` (frontend) and `npm test` (backend) pass before calling any task done.
- Every data-loading screen handles loading, error, and empty states.
- AI features are tested against realistic vulnerable code (`sample-vulnerable-app/`), and failures are explained by cause: redaction, prompt, Zod validation, rate limit, or code.
