import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import AdmZip from 'adm-zip';

import app from '../server.js';
import { extractZipSafely, resolveSafeEntryPath } from '../services/zipExtractor.js';
import { parseSemgrepOutput, normalizeSeverity, normalizeRelativePath } from '../services/semgrepRunner.js';
import { parseIdParam, HttpError } from '../middleware/errorHandler.js';

async function withTempDir(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'secscan-test-'));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

test('resolveSafeEntryPath rejects Zip-Slip traversal, absolute, and drive paths', () => {
  const root = path.resolve('/tmp/extract-root');
  assert.throws(() => resolveSafeEntryPath(root, '../evil.js'), /Zip-Slip/);
  assert.throws(() => resolveSafeEntryPath(root, 'sub/../../evil.js'), /Zip-Slip/);
  assert.throws(() => resolveSafeEntryPath(root, '/etc/passwd'), /absolute/);
  assert.throws(() => resolveSafeEntryPath(root, 'C:\\Windows\\system32\\cmd.exe'), /Unsafe/);
  const safe = resolveSafeEntryPath(root, 'src/index.js');
  assert.equal(safe, path.join(root, 'src', 'index.js'));
});

test('extractZipSafely extracts valid archive and rejects Zip-Slip archive', async () => {
  await withTempDir(async (tmpDir) => {
    const validZipPath = path.join(tmpDir, 'valid.zip');
    const validZip = new AdmZip();
    validZip.addFile('app/index.js', Buffer.from('console.log("ok");\n'));
    validZip.writeZip(validZipPath);

    const extractDir = path.join(tmpDir, 'out-valid');
    await extractZipSafely(validZipPath, extractDir);
    const content = await fs.readFile(path.join(extractDir, 'app', 'index.js'), 'utf8');
    assert.equal(content, 'console.log("ok");\n');

    const evilZipPath = path.join(tmpDir, 'evil.zip');
    const evilZip = new AdmZip();
    evilZip.addFile('ok.js', Buffer.from('1'));
    // Add entry with traversal path manually via header entryName
    evilZip.addFile('placeholder.txt', Buffer.from('pwned'));
    evilZip.getEntries()[1].entryName = '../../outside.txt';
    evilZip.writeZip(evilZipPath);

    const evilExtractDir = path.join(tmpDir, 'out-evil');
    await assert.rejects(() => extractZipSafely(evilZipPath, evilExtractDir), /Zip-Slip/);

    const exists = await fs
      .access(evilExtractDir)
      .then(() => true)
      .catch(() => false);
    assert.equal(exists, false, 'extractDir should be removed after Zip-Slip rejection');
  });
});

test('parseSemgrepOutput normalizes severity, relative path, and ±5 line snippet', async () => {
  await withTempDir(async (extractDir) => {
    const srcDir = path.join(extractDir, 'src');
    await fs.mkdir(srcDir, { recursive: true });
    const lines = Array.from({ length: 15 }, (_, i) => `const line${i + 1} = ${i + 1};`).join('\n');
    const targetFile = path.join(srcDir, 'db.js');
    await fs.writeFile(targetFile, lines, 'utf8');

    const mockSemgrepJson = JSON.stringify({
      results: [
        {
          check_id: 'javascript.lang.security.audit.sqli.node-sqli',
          path: targetFile,
          start: { line: 8 },
          extra: {
            severity: 'ERROR',
            message: 'Potential SQL injection',
          },
        },
      ],
    });

    const findings = await parseSemgrepOutput(mockSemgrepJson, extractDir);
    assert.equal(findings.length, 1);
    assert.equal(findings[0].severity, 'Error');
    assert.equal(findings[0].file_path, 'src/db.js');
    assert.equal(findings[0].line_number, 8);
    assert.match(findings[0].code_snippet, /3: const line3 = 3;/);
    assert.match(findings[0].code_snippet, /13: const line13 = 13;/);
  });
});

test('normalizeSeverity, normalizeRelativePath, and parseIdParam handle edge cases', () => {
  assert.equal(normalizeSeverity('WARNING'), 'Warning');
  assert.equal(normalizeSeverity('unknown'), 'Info');
  assert.equal(normalizeRelativePath('/a/b', '/a/b/c/d.js'), 'c/d.js');
  assert.equal(normalizeRelativePath('C:\\tmp\\extract', '/src/app/index.js', '/src'), 'app/index.js');
  assert.equal(parseIdParam('42'), 42);
  assert.throws(() => parseIdParam('0'), HttpError);
  assert.throws(() => parseIdParam('abc'), HttpError);
});

test('Express routes validate inputs and return structured JSON errors', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const badProjectRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '' }),
    });
    assert.equal(badProjectRes.status, 400);
    const badProjectBody = await badProjectRes.json();
    assert.ok(badProjectBody.error);

    const badFindingRes = await fetch(`${baseUrl}/api/findings/not-a-number`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Resolved' }),
    });
    assert.equal(badFindingRes.status, 400);

    const missingZipRes = await fetch(`${baseUrl}/api/projects/1/scans`, {
      method: 'POST',
    });
    assert.equal(missingZipRes.status, 400);
    const missingZipBody = await missingZipRes.json();
    assert.match(missingZipBody.error, /zip/i);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
