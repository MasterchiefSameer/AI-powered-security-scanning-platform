import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/index.js';
import { asyncHandler, HttpError, parseIdParam } from '../middleware/errorHandler.js';

const router = Router();

const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(255),
  description: z.string().trim().max(2000).optional().default(''),
});

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, description } = createProjectSchema.parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO projects (name, description)
       VALUES ($1, $2)
       RETURNING id, name, description, created_at`,
      [name, description || null]
    );
    res.status(201).json({ project: rows[0] });
  })
);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT
         p.id,
         p.name,
         p.description,
         p.created_at,
         COUNT(s.id)::int AS scan_count,
         (
           SELECT s2.status
           FROM scans s2
           WHERE s2.project_id = p.id
           ORDER BY s2.created_at DESC
           LIMIT 1
         ) AS latest_scan_status,
         (
           SELECT s2.created_at
           FROM scans s2
           WHERE s2.project_id = p.id
           ORDER BY s2.created_at DESC
           LIMIT 1
         ) AS latest_scan_at
       FROM projects p
       LEFT JOIN scans s ON s.project_id = p.id
       GROUP BY p.id
       ORDER BY p.created_at DESC`
    );
    res.json({ projects: rows });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const projectId = parseIdParam(req.params.id, 'project ID');
    const projectRes = await pool.query(
      'SELECT id, name, description, created_at FROM projects WHERE id = $1',
      [projectId]
    );

    if (projectRes.rows.length === 0) {
      throw new HttpError(404, 'Project not found');
    }

    const scansRes = await pool.query(
      `SELECT id, project_id, status, error_message, total_findings, created_at, completed_at
       FROM scans
       WHERE project_id = $1
       ORDER BY created_at DESC`,
      [projectId]
    );

    res.json({
      project: projectRes.rows[0],
      scans: scansRes.rows,
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const projectId = parseIdParam(req.params.id, 'project ID');
    const { rows } = await pool.query(
      'DELETE FROM projects WHERE id = $1 RETURNING id',
      [projectId]
    );

    if (rows.length === 0) {
      throw new HttpError(404, 'Project not found');
    }

    res.json({ deleted: true, id: rows[0].id });
  })
);

export default router;
