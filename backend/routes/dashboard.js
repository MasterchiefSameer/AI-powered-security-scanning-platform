import { Router } from 'express';
import { pool } from '../db/index.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const [projectsRes, scansRes, findingsRes, severityRes, recentScansRes, recentFindingsRes] =
      await Promise.all([
        pool.query('SELECT COUNT(*)::int AS total FROM projects'),
        pool.query(
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed,
             COUNT(*) FILTER (WHERE status = 'Failed')::int AS failed,
             COUNT(*) FILTER (WHERE status IN ('Pending', 'Running'))::int AS active
           FROM scans`
        ),
        pool.query(
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'Open')::int AS open
           FROM findings`
        ),
        pool.query(
          `SELECT severity, COUNT(*)::int AS count
           FROM findings
           GROUP BY severity`
        ),
        pool.query(
          `SELECT
             s.id,
             s.project_id,
             p.name AS project_name,
             s.status,
             s.total_findings,
             s.created_at,
             s.completed_at
           FROM scans s
           JOIN projects p ON p.id = s.project_id
           ORDER BY s.created_at DESC
           LIMIT 10`
        ),
        pool.query(
          `SELECT
             f.id,
             f.scan_id,
             p.name AS project_name,
             f.title,
             f.severity,
             f.file_path,
             f.line_number,
             f.status,
             f.created_at
           FROM findings f
           JOIN scans s ON s.id = f.scan_id
           JOIN projects p ON p.id = s.project_id
           ORDER BY f.created_at DESC
           LIMIT 10`
        ),
      ]);

    const severityBreakdown = { Error: 0, Warning: 0, Info: 0 };
    for (const row of severityRes.rows) {
      if (row.severity in severityBreakdown) {
        severityBreakdown[row.severity] = row.count;
      }
    }

    const scanRow = scansRes.rows[0];
    const findingRow = findingsRes.rows[0];

    res.json({
      totals: {
        projects: projectsRes.rows[0].total,
        scans: scanRow.total,
        completed_scans: scanRow.completed,
        failed_scans: scanRow.failed,
        active_scans: scanRow.active,
        total_findings: findingRow.total,
        open_findings: findingRow.open,
      },
      severity_breakdown: severityBreakdown,
      recent_scans: recentScansRes.rows,
      recent_findings: recentFindingsRes.rows,
    });
  })
);

export default router;
