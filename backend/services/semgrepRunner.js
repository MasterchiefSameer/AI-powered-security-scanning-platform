import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SEVERITY_MAP = {
  ERROR: 'Error',
  WARNING: 'Warning',
  INFO: 'Info',
};

export function normalizeSeverity(rawSeverity) {
  const key = String(rawSeverity || '').toUpperCase();
  return SEVERITY_MAP[key] || 'Info';
}

export function formatRuleTitle(ruleId) {
  if (!ruleId) return 'Security Finding';
  const lastSegment = String(ruleId).split('.').pop() || ruleId;
  return lastSegment
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .slice(0, 255);
}

export function normalizeRelativePath(extractDir, filePath) {
  const rootDir = path.resolve(extractDir);
  const absFile = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(rootDir, filePath);
  const rel = path.relative(rootDir, absFile);
  return rel.replace(/\\/g, '/');
}

export async function extractCodeSnippet(absFilePath, targetLine, contextLines = 5) {
  try {
    const content = await fs.readFile(absFilePath, 'utf8');
    const lines = content.split(/\r?\n/);
    const lineNum = Math.max(1, Number(targetLine) || 1);
    const startIdx = Math.max(0, lineNum - 1 - contextLines);
    const endIdx = Math.min(lines.length, lineNum + contextLines);
    return lines
      .slice(startIdx, endIdx)
      .map((line, idx) => `${startIdx + idx + 1}: ${line}`)
      .join('\n');
  } catch {
    return null;
  }
}

export async function parseSemgrepOutput(rawOutput, extractDir) {
  let parsed;
  try {
    parsed = typeof rawOutput === 'string' ? JSON.parse(rawOutput) : rawOutput;
  } catch {
    throw new Error('Semgrep returned invalid JSON output');
  }

  const results = Array.isArray(parsed?.results) ? parsed.results : [];
  const findings = [];

  for (const result of results) {
    const ruleId = String(result.check_id || 'unknown-rule').slice(0, 255);
    const lineNumber = Math.max(1, Number(result.start?.line) || 1);
    const relativePath = normalizeRelativePath(extractDir, result.path || '');
    const absPath = path.resolve(extractDir, relativePath);
    const snippet = await extractCodeSnippet(absPath, lineNumber, 5);

    findings.push({
      rule_id: ruleId,
      title: formatRuleTitle(ruleId),
      severity: normalizeSeverity(result.extra?.severity),
      file_path: relativePath,
      line_number: lineNumber,
      code_snippet: snippet ?? result.extra?.lines ?? null,
      description: String(result.extra?.message || 'Security issue detected by Semgrep'),
    });
  }

  return findings;
}

export async function runSemgrep(extractDir) {
  const timeout = Number(process.env.SCAN_TIMEOUT_MS) || 120000;
  const args = [
    '--config', 'p/javascript',
    '--config', 'p/nodejs',
    '--config', 'p/security-audit',
    '--json',
    extractDir,
  ];

  try {
    const { stdout, stderr } = await execFileAsync('semgrep', args, {
      maxBuffer: 20 * 1024 * 1024,
      timeout,
    });
    if (stderr && stderr.trim()) {
      console.warn('Semgrep stderr:', stderr.trim());
    }
    return await parseSemgrepOutput(stdout, extractDir);
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new Error('Semgrep CLI is not installed or not in PATH');
    }
    if (err.stderr) {
      console.error('Semgrep error stderr:', String(err.stderr).trim());
    }
    throw new Error(`Semgrep scan failed: ${err.message}`);
  }
}
