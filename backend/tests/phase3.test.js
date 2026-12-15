import test from 'node:test';
import assert from 'node:assert/strict';

import { redactSecrets } from '../services/secretRedactor.js';
import {
  buildAiPrompt,
  generateAiInsight,
  parseAiJsonResponse,
} from '../services/aiService.js';
import { getOrCreateAiInsight } from '../routes/findings.js';
import { HttpError } from '../middleware/errorHandler.js';

test('redactSecrets masks API keys, passwords, JWTs, Bearer tokens, private keys, and DB URLs', () => {
  const sample = [
    'const openai = "sk-proj-1234567890abcdef";',
    'const gcp = "AIzaSyD-1234567890abcdefghij";',
    'const gh = "ghp_1234567890abcdefghijklmnop";',
    'const password = "superSecretPassword!";',
    'const cfg = { api_key: \'my-secret-key-val\' };',
    'const auth = "Bearer eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyIjoiYSJ9.signature123";',
    'const db = "postgresql://admin:hunter2@db.example.com:5432/prod";',
    '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----',
  ].join('\n');

  const redacted = redactSecrets(sample);

  assert.doesNotMatch(redacted, /sk-proj-1234567890abcdef/);
  assert.doesNotMatch(redacted, /AIzaSyD-1234567890abcdefghij/);
  assert.doesNotMatch(redacted, /ghp_1234567890abcdefghijklmnop/);
  assert.doesNotMatch(redacted, /superSecretPassword!/);
  assert.doesNotMatch(redacted, /my-secret-key-val/);
  assert.doesNotMatch(redacted, /eyJhbGciOiJIUzI1NiJ9/);
  assert.doesNotMatch(redacted, /admin:hunter2/);
  assert.doesNotMatch(redacted, /MIIEowIBAAKCAQEA/);
  assert.match(redacted, /\[REDACTED\]/);
  assert.match(redacted, /\[REDACTED_PRIVATE_KEY\]/);
  assert.match(redacted, /postgresql:\/\/\[REDACTED\]@db\.example\.com:5432\/prod/);
});

test('buildAiPrompt includes only minimal finding context with redacted secrets', () => {
  const prompt = buildAiPrompt({
    rule_id: 'js.sqli',
    file_path: 'src/db.js',
    line_number: 12,
    description: 'SQL injection with password="leak"',
    code_snippet: 'const dbUrl = "postgres://u:p@localhost/app";',
  });

  assert.match(prompt, /Rule ID: js\.sqli/);
  assert.match(prompt, /File Path: src\/db\.js:12/);
  assert.doesNotMatch(prompt, /u:p@localhost/);
  assert.doesNotMatch(prompt, /"leak"/);
});

test('parseAiJsonResponse handles plain JSON, markdown fences, and rejects malformed output', () => {
  const validPayload = {
    explanation: 'User input is concatenated into SQL.',
    impact: 'Full database read/write compromise.',
    fixed_code: 'db.query("SELECT * FROM users WHERE id = $1", [id]);',
    fix_rationale: 'Parameterized queries separate SQL structure from data.',
  };

  const plain = parseAiJsonResponse(JSON.stringify(validPayload));
  assert.deepEqual(plain, validPayload);

  const fenced = parseAiJsonResponse('```json\n' + JSON.stringify(validPayload) + '\n```');
  assert.deepEqual(fenced, validPayload);

  assert.throws(() => parseAiJsonResponse('not-json'), /invalid JSON/);
  assert.throws(() => parseAiJsonResponse(JSON.stringify({ explanation: 'only one field' })));
});

test('generateAiInsight returns 503 when no API key is configured', async () => {
  await assert.rejects(
    () => generateAiInsight({ rule_id: 'r', file_path: 'a.js', line_number: 1 }, { env: {} }),
    (err) => err instanceof HttpError && err.status === 503 && err.message === 'AI unavailable, retry'
  );
});

test('generateAiInsight retries HTTP 429 with backoff and succeeds on third attempt', async () => {
  let calls = 0;
  const delays = [];

  const mockFetch = async () => {
    calls += 1;
    if (calls < 3) {
      return { ok: false, status: 429, json: async () => ({}) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    explanation: 'Explained',
                    impact: 'High',
                    fixed_code: 'safe()',
                    fix_rationale: 'Parameterized',
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  };

  const result = await generateAiInsight(
    {
      rule_id: 'js.test',
      file_path: 'app.js',
      line_number: 4,
      description: 'Test',
      code_snippet: 'unsafe()',
    },
    {
      env: { GEMINI_API_KEY: 'test-key' },
      fetchImpl: mockFetch,
      sleepImpl: async (ms) => delays.push(ms),
      baseBackoffMs: 10,
    }
  );

  assert.equal(calls, 3);
  assert.deepEqual(delays, [10, 20]);
  assert.equal(result.explanation, 'Explained');
  assert.equal(result.model_used, 'gemini:gemini-3.5-flash-lite');
});

test('generateAiInsight returns 503 when 429 retries are exhausted or request aborts', async () => {
  const always429 = async () => ({ ok: false, status: 429 });
  await assert.rejects(
    () =>
      generateAiInsight(
        { rule_id: 'r', file_path: 'a.js', line_number: 1 },
        {
          env: { OPENROUTER_API_KEY: 'or-key' },
          fetchImpl: always429,
          sleepImpl: async () => {},
          baseBackoffMs: 1,
        }
      ),
    (err) => err instanceof HttpError && err.status === 503 && err.message === 'AI unavailable, retry'
  );

  const abortFetch = async () => {
    const err = new Error('The operation was aborted');
    err.name = 'AbortError';
    throw err;
  };
  await assert.rejects(
    () =>
      generateAiInsight(
        { rule_id: 'r', file_path: 'a.js', line_number: 1 },
        { env: { GEMINI_API_KEY: 'k' }, fetchImpl: abortFetch }
      ),
    (err) => err instanceof HttpError && err.status === 503 && err.message === 'AI unavailable, retry'
  );
});

test('getOrCreateAiInsight uses PostgreSQL cache before calling generator', async () => {
  const cachedRow = {
    id: 1,
    finding_id: 10,
    explanation: 'Cached explanation',
    impact: 'Cached impact',
    fixed_code: 'cached()',
    fix_rationale: 'Cached rationale',
    model_used: 'gemini:gemini-2.5-flash',
  };

  let generatorCalls = 0;
  const mockDbHit = {
    query: async () => ({ rows: [cachedRow] }),
  };

  const hitResult = await getOrCreateAiInsight(10, mockDbHit, async () => {
    generatorCalls += 1;
    return cachedRow;
  });

  assert.equal(hitResult.cached, true);
  assert.equal(hitResult.insight.explanation, 'Cached explanation');
  assert.equal(generatorCalls, 0);

  // Cache miss inserts into ai_insights and returns cached: false
  let queryStep = 0;
  const mockDbMiss = {
    query: async () => {
      queryStep += 1;
      if (queryStep === 1) return { rows: [] }; // cache miss
      if (queryStep === 2) {
        return {
          rows: [{ id: 11, rule_id: 'r', file_path: 'a.js', line_number: 1, description: 'd', code_snippet: 'c' }],
        };
      }
      return { rows: [{ ...cachedRow, finding_id: 11, explanation: 'Fresh' }] };
    },
  };

  const missResult = await getOrCreateAiInsight(11, mockDbMiss, async () => {
    generatorCalls += 1;
    return {
      explanation: 'Fresh',
      impact: 'High',
      fixed_code: 'safe()',
      fix_rationale: 'Because',
      model_used: 'gemini:gemini-2.5-flash',
    };
  });

  assert.equal(generatorCalls, 1);
  assert.equal(missResult.cached, false);
  assert.equal(missResult.insight.explanation, 'Fresh');
});
