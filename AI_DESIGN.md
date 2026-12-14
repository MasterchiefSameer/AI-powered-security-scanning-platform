# AI Design & Safety

CodeGuard sends static analysis findings to an LLM on demand when a developer asks for an explanation or suggested fix. The AI layer never modifies uploaded source files, never sees the full project, and never blocks or fails a Semgrep scan.

## 1. Secret Redaction (`backend/services/secretRedactor.js`)

Before any finding text leaves the server, `redactSecrets()` masks credentials in both `finding.code_snippet` and `finding.description`:

- **PEM private keys** (`-----BEGIN ... PRIVATE KEY----- ... -----END ... PRIVATE KEY-----`) → `[REDACTED_PRIVATE_KEY]`
- **Database and broker URLs with embedded credentials** (`postgres://`, `postgresql://`, `mongodb://`, `mongodb+srv://`, `mysql://`, `redis://`, `amqp://`) → preserves scheme and host, replaces `user:pass` with `[REDACTED]`
- **Authorization headers** (`Bearer <token>`) → `Bearer [REDACTED]`
- **Known token prefixes** (`sk-...`, `AIza...`, `ghp_...`/`gho_...`, `xoxb-...`, `AKIA...`) → `[REDACTED]`
- **JWTs** (`eyJ... . eyJ... . ...`) → `[REDACTED]`
- **Hardcoded secret assignments** (`password`, `passwd`, `pwd`, `secret`, `api_key`, `access_token`, `auth_token`, `private_key`, `jwt_secret` assigned to quoted strings) → preserves variable name and quotes, replaces value with `[REDACTED]`

## 2. Minimal Context & Prompt (`backend/services/aiService.js`)

`buildAiPrompt(finding)` sends only the metadata and `±5` surrounding lines captured by `semgrepRunner.js`:

```text
You are an application security engineer reviewing a Semgrep static analysis finding in a Node.js project.
Respond ONLY with a single valid JSON object (no markdown, no prose outside JSON) with these exact keys:
- "explanation": plain-language explanation of the vulnerability and a brief exploit scenario.
- "impact": potential security impact (e.g., SQL injection data leak, RCE, credential exposure).
- "fixed_code": secure replacement code snippet for the vulnerable lines.
- "fix_rationale": concise explanation of why the fix resolves the vulnerability.

Rule ID: <finding.rule_id>
File Path: <finding.file_path>:<finding.line_number>
Semgrep Message: <redacted description>
Code Snippet:
<redacted ±5 line snippet>
```

## 3. Output Parsing & Zod Validation

Even when JSON mode is requested, models occasionally wrap output in markdown fences. `parseAiJsonResponse()` strips leading/trailing ```` ```json ```` fences with `stripMarkdownFences()`, parses JSON, and validates against `aiInsightSchema`:

```js
export const aiInsightSchema = z.object({
  explanation: z.string().trim().min(1),
  impact: z.string().trim().min(1),
  fixed_code: z.string().trim().min(1),
  fix_rationale: z.string().trim().min(1),
});
```

If JSON parsing or Zod validation fails, the service rejects the response instead of storing partial or malformed text.

## 4. Provider Routing, Timeouts, and Retries

- **Provider selection:** Uses Gemini (`gemini-2.5-flash` by default) when `GEMINI_API_KEY` is set; otherwise falls back to OpenRouter (`meta-llama/llama-3.3-70b-instruct:free` by default) when `OPENROUTER_API_KEY` is set.
- **Timeout:** Each request uses an `AbortController` with a `15000ms` timeout.
- **Rate-limit backoff:** HTTP `429`, `502`, `503`, and `504` responses retry up to 3 total attempts with exponential backoff (`1000ms`, `2000ms`).
- **Graceful fallback:** If API keys are missing, retries are exhausted, the request times out, or validation fails, `generateAiInsight()` throws `HttpError(503, 'AI unavailable, retry')`. The finding drawer keeps showing all Semgrep metadata and renders an **"AI unavailable, retry"** button.

## 5. PostgreSQL Caching & Human Review

- `getOrCreateAiInsight()` in `backend/routes/findings.js` queries `ai_insights` by `finding_id` before calling the LLM.
- Cache misses insert/upsert (`ON CONFLICT (finding_id) DO UPDATE`) so repeated clicks or concurrent requests do not trigger duplicate LLM calls.
- The UI displays **"AI-generated explanation & fix — requires human review before applying."** above every AI analysis and diff view.
