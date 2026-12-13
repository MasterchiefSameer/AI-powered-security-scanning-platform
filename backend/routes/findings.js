import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/index.js';
import { asyncHandler, HttpError, parseIdParam } from '../middleware/errorHandler.js';

const router = Router();

const updateFindingSchema = z.object({
  status: z.enum(['Open', 'Resolved', 'Ignored']),
});

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const findingId = parseIdParam(req.params.id, 'finding ID');
    const { status } = updateFindingSchema.parse(req.body);

    const { rows } = await pool.query(
      `UPDATE findings
       SET status = $1
       WHERE id = $2
       RETURNING id, scan_id, rule_id, title, severity, file_path, line_number, code_snippet, description, status, created_at`,
      [status, findingId]
    );

    if (rows.length === 0) {
      throw new HttpError(404, 'Finding not found');
    }

    res.json({ finding: rows[0] });
  })
);

export default router;
