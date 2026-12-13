import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../db/index.js';
import { extractZipSafely } from './zipExtractor.js';
import { runSemgrep } from './semgrepRunner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTRACT_BASE_DIR = path.resolve(__dirname, '..', 'tmp', 'extracts');

async function persistFindingsAndComplete(scanId, findings) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const f of findings) {
      await client.query(
        `INSERT INTO findings
          (scan_id, rule_id, title, severity, file_path, line_number, code_snippet, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          scanId,
          f.rule_id,
          f.title,
          f.severity,
          f.file_path,
          f.line_number,
          f.code_snippet,
          f.description,
        ]
      );
    }

    await client.query(
      `UPDATE scans
       SET status = 'Completed', total_findings = $1, completed_at = NOW()
       WHERE id = $2`,
      [findings.length, scanId]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function processScan(scanId, zipPath) {
  const extractDir = path.join(EXTRACT_BASE_DIR, `scan-${scanId}-${Date.now()}`);

  try {
    await pool.query("UPDATE scans SET status = 'Running' WHERE id = $1", [scanId]);

    await extractZipSafely(zipPath, extractDir);
    const findings = await runSemgrep(extractDir);
    await persistFindingsAndComplete(scanId, findings);
  } catch (err) {
    console.error(`Scan ${scanId} failed:`, err.message);
    await pool
      .query(
        `UPDATE scans
         SET status = 'Failed', error_message = $1, completed_at = NOW()
         WHERE id = $2`,
        [err.message || 'Scan failed', scanId]
      )
      .catch((dbErr) => {
        console.error(`Failed to mark scan ${scanId} as Failed:`, dbErr.message);
      });
  } finally {
    await fs.rm(extractDir, { recursive: true, force: true }).catch(() => {});
    if (zipPath) {
      await fs.rm(zipPath, { force: true }).catch(() => {});
    }
  }
}

export function enqueueScan(scanId, zipPath) {
  setImmediate(() => {
    processScan(scanId, zipPath).catch((err) => {
      console.error(`Unhandled worker error for scan ${scanId}:`, err.message);
    });
  });
}
