import { z } from 'zod';
import { HttpError } from '../middleware/errorHandler.js';
import { redactSecrets } from './secretRedactor.js';

export const aiInsightSchema = z.object({
  explanation: z.string().trim().min(1),
  impact: z.string().trim().min(1),
  fixed_code: z.string().trim().min(1),
  fix_rationale: z.string().trim().min(1),
});

const DEFAULT_TIMEOUT_MS = 15000;
const MAX_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 1000;

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function stripMarkdownFences(text) {
  const trimmed = String(text || '').trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function parseAiJsonResponse(rawText) {
  const cleaned = stripMarkdownFences(rawText);
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('LLM returned invalid JSON');
  }
  return aiInsightSchema.parse(parsed);
}

export function buildAiPrompt(finding) {
  const redactedSnippet = redactSecrets(finding.code_snippet || '');
  const redactedDescription = redactSecrets(finding.description || '');

  return [
    'You are an application security engineer reviewing a Semgrep static analysis finding in a Node.js project.',
    'Respond ONLY with a single valid JSON object (no markdown, no prose outside JSON) with these exact keys:',
    '- "explanation": plain-language explanation of the vulnerability and a brief exploit scenario.',
    '- "impact": potential security impact (e.g., SQL injection data leak, RCE, credential exposure).',
    '- "fixed_code": secure replacement code snippet for the vulnerable lines.',
    '- "fix_rationale": concise explanation of why the fix resolves the vulnerability.',
    '',
    `Rule ID: ${finding.rule_id}`,
    `File Path: ${finding.file_path}:${finding.line_number}`,
    `Semgrep Message: ${redactedDescription}`,
    'Code Snippet:',
    redactedSnippet || '(no snippet available)',
  ].join('\n');
}

async function readErrorDetail(res) {
  try {
    if (typeof res.text === 'function') {
      const body = await res.text();
      if (!body) return '';
      try {
        const parsed = JSON.parse(body);
        const msg = parsed?.error?.message || parsed?.message;
        return msg ? `: ${String(msg).slice(0, 300)}` : `: ${body.slice(0, 300)}`;
      } catch {
        return `: ${body.slice(0, 300)}`;
      }
    }
  } catch {
    // Ignore body read failures on error responses
  }
  return '';
}

async function callGemini({ prompt, apiKey, model, fetchImpl, signal }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const detail = await readErrorDetail(res);
    const err = new Error(`Gemini API HTTP ${res.status}${detail}`);
    err.httpStatus = res.status;
    throw err;
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini API returned empty content');
  }
  return text;
}

async function callOpenRouter({ prompt, apiKey, model, fetchImpl, signal }) {
  const res = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal,
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    const detail = await readErrorDetail(res);
    const err = new Error(`OpenRouter API HTTP ${res.status}${detail}`);
    err.httpStatus = res.status;
    throw err;
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('OpenRouter API returned empty content');
  }
  return text;
}

function resolveProviderConfig(env = process.env) {
  if (env.GEMINI_API_KEY) {
    return {
      provider: 'gemini',
      apiKey: env.GEMINI_API_KEY,
      model: env.AI_MODEL || 'gemini-3.5-flash-lite',
    };
  }
  if (env.OPENROUTER_API_KEY) {
    return {
      provider: 'openrouter',
      apiKey: env.OPENROUTER_API_KEY,
      model: env.AI_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
    };
  }
  return null;
}

function isRetryableStatus(status) {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

/**
 * Generate and validate a structured AI security insight for a finding.
 * Throws HttpError(503, 'AI unavailable, retry') on any provider, timeout, or validation failure.
 */
export async function generateAiInsight(finding, options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const sleepImpl = options.sleepImpl || defaultSleep;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const baseBackoffMs = options.baseBackoffMs ?? BASE_BACKOFF_MS;

  const config = resolveProviderConfig(env);
  if (!config) {
    throw new HttpError(503, 'AI unavailable, retry');
  }

  const prompt = buildAiPrompt(finding);
  let lastError;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const rawText =
        config.provider === 'gemini'
          ? await callGemini({
              prompt,
              apiKey: config.apiKey,
              model: config.model,
              fetchImpl,
              signal: controller.signal,
            })
          : await callOpenRouter({
              prompt,
              apiKey: config.apiKey,
              model: config.model,
              fetchImpl,
              signal: controller.signal,
            });

      const insight = parseAiJsonResponse(rawText);
      return {
        ...insight,
        model_used: `${config.provider}:${config.model}`,
      };
    } catch (err) {
      lastError = err;
      const retryable = isRetryableStatus(err.httpStatus);
      if (retryable && attempt < MAX_ATTEMPTS - 1) {
        const delayMs = baseBackoffMs * 2 ** attempt;
        await sleepImpl(delayMs);
        continue;
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  console.error('AI enrichment failed:', lastError?.message || 'Unknown error');
  throw new HttpError(503, 'AI unavailable, retry');
}
