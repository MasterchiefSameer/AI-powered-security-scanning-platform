import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import app from '../server.js';
import { pool } from '../db/index.js';
import { extractZipSafely } from '../services/zipExtractor.js';
import { redactSecrets } from '../services/secretRedactor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');

after(async () => {
  await pool.end().catch(() => {});
});

test('sample-vulnerable-app.zip extracts safely and secretRedactor masks its credentials', async () => {
  const zipPath = path.join(ROOT_DIR, 'sample-vulnerable-app.zip');
  const extractDir = await fs.mkdtemp(path.join(os.tmpdir(), 'secscan-sample-'));

  try {
    await extractZipSafely(zipPath, extractDir);
    const serverCode = await fs.readFile(path.join(extractDir, 'server.js'), 'utf8');

    assert.match(serverCode, /SELECT id, username, email FROM users/);
    assert.match(serverCode, /exec\('ping -c 1 ' \+ host/);

    const redacted = redactSecrets(serverCode);
    assert.doesNotMatch(redacted, /sk-live-1234567890abcdef123456/);
    assert.doesNotMatch(redacted, /super-secret-dev-jwt-key-999/);
    assert.doesNotMatch(redacted, /postgres:devpassword123/);
    assert.match(redacted, /\[REDACTED\]/);
  } finally {
    await fs.rm(extractDir, { recursive: true, force: true }).catch(() => {});
  }
});

test('Express API + PostgreSQL roundtrip (health, projects, dashboard stats)', async (t) => {
  try {
    await pool.query('SELECT 1');
  } catch {
    t.skip('PostgreSQL is not reachable in this environment');
    return;
  }

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  let createdProjectId = null;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.db, 'connected');

    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'phase5-integration-test',
        description: 'Temporary test project',
      }),
    });
    assert.equal(createRes.status, 201);
    const { project } = await createRes.json();
    createdProjectId = project.id;
    assert.equal(project.name, 'phase5-integration-test');

    const getRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}`);
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.project.id, createdProjectId);
    assert.ok(Array.isArray(getBody.scans));

    const statsRes = await fetch(`${baseUrl}/api/dashboard/stats`);
    assert.equal(statsRes.status, 200);
    const statsBody = await statsRes.json();
    assert.ok(typeof statsBody.totals.projects === 'number');
    assert.ok('Error' in statsBody.severity_breakdown);

    const delRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.deleted, true);
    assert.equal(delBody.id, createdProjectId);

    const afterDelRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}`);
    assert.equal(afterDelRes.status, 404);
    createdProjectId = null;
  } finally {
    if (createdProjectId) {
      await pool.query('DELETE FROM projects WHERE id = $1', [createdProjectId]).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
  }
});
