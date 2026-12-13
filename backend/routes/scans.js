import fs from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/index.js';
import { asyncHandler, HttpError, parseIdParam } from '../middleware/errorHandler.js';
import { uploadZip } from '../middleware/upload.js';
import { enqueueScan } from '../services/scanWorker.js';

const router = Router();

const findingsFilterSchema = z.object({
  severity: z.enum(['Error', 'Warning', 'Info']).optional(),
  status: z.enum(['Open', 'Resolved', 'Ignored']).optional(),
});

router.post(
  '/projects/:id/scans',
  uploadZip.single('file'),
  asyncHandler(async (req, res) => {
    const projectId = parseIdParam(req.params.id, 'project ID');

    if (!req.file) {
      throw new HttpError(400, 'A .zip archive file is required (field name: file)');
    }

    try {
      const projectRes = await pool.query('SELECT id FROM projects WHERE id = $1', [projectId]);
      if (projectRes.rows.length === 0) {
        throw new HttpError(404, 'Project not found');
      }

      const scanRes = await pool.query(
        `INSERT INTO scans (project_id, status)
         VALUES ($1, 'Pending')
         RETURNING id, project_id, status, error_message, total_findings, created_at, completed_at`,
        [projectId]
      );

      const scan = scanRes.rows[0];
      enqueueScan(scan.id, req.file.path);

      res.status(202).json({ scan });
    } catch (err) {
      await fs.rm(req.file.path, { force: true }).catch(() => {});
      throw err;
    }
  })
);

router.get(
  '/scans/:id',
  asyncHandler(async (req, res) => {
    const scanId = parseIdParam(req.params.id, 'scan ID');
    const { rows } = await pool.query(
      `SELECT
         s.id,
         s.project_id,
         p.name AS project_name,
         s.status,
         s.error_message,
         s.total_findings,
         s.created_at,
         s.completed_at
       FROM scans s
       JOIN projects p ON p.id = s.project_id
       WHERE s.id = $1`,
      [scanId]
    );

    if (rows.length === 0) {
      throw new HttpError(404, 'Scan not found');
    }

    res.json({ scan: rows[0] });
  })
);

router.get(
  '/scans/:id/findings',
  asyncHandler(async (req, res) => {
    const scanId = parseIdParam(req.params.id, 'scan ID');
    const filters = findingsFilterSchema.parse({
      severity: req.query.severity || undefined,
      status: req.query.status || undefined,
    });

    const scanCheck = await pool.query('SELECT id FROM scans WHERE id = $1', [scanId]);
    if (scanCheck.rows.length === 0) {
      throw new HttpError(404, 'Scan not found');
    }

    const conditions = ['f.scan_id = $1'];
    const params = [scanId];

    if (filters.severity) {
      params.push(filters.severity);
      conditions.push(`f.severity = $${params.length}`);
    }
    if (filters.status) {
      params.push(filters.status);
      conditions.push(`f.status = $${params.length}`);
    }

    const { rows } = await pool.query(
      `SELECT
         f.id,
         f.scan_id,
         f.rule_id,
         f.title,
         f.severity,
         f.file_path,
         f.line_number,
         f.code_snippet,
         f.description,
         f.status,
         f.created_at,
         (ai.id IS NOT NULL) AS has_ai_insight
       FROM findings f
       LEFT JOIN ai_insights ai ON ai.finding_id = f.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY
         CASE f.severity WHEN 'Error' THEN 1 WHEN 'Warning' THEN 2 ELSE 3 END,
         f.id ASC`,
      params
    );

    res.json({ findings: rows });
  })
);

export default router;
