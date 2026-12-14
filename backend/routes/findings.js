import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/index.js';
import { asyncHandler, HttpError, parseIdParam } from '../middleware/errorHandler.js';
import { generateAiInsight } from '../services/aiService.js';

const router = Router();

const updateFindingSchema = z.object({
  status: z.enum(['Open', 'Resolved', 'Ignored']),
});

const INSIGHT_COLUMNS =
  'id, finding_id, explanation, impact, fixed_code, fix_rationale, model_used, created_at';

export async function getOrCreateAiInsight(
  findingId,
  db = pool,
  generator = generateAiInsight
) {
  const cachedRes = await db.query(
    `SELECT ${INSIGHT_COLUMNS} FROM ai_insights WHERE finding_id = $1`,
    [findingId]
  );
  if (cachedRes.rows.length > 0) {
    return { insight: cachedRes.rows[0], cached: true };
  }

  const findingRes = await db.query(
    `SELECT id, rule_id, title, severity, file_path, line_number, code_snippet, description
     FROM findings
     WHERE id = $1`,
    [findingId]
  );
  if (findingRes.rows.length === 0) {
    throw new HttpError(404, 'Finding not found');
  }

  const generated = await generator(findingRes.rows[0]);

  const savedRes = await db.query(
    `INSERT INTO ai_insights
       (finding_id, explanation, impact, fixed_code, fix_rationale, model_used)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (finding_id) DO UPDATE SET
       explanation = EXCLUDED.explanation,
       impact = EXCLUDED.impact,
       fixed_code = EXCLUDED.fixed_code,
       fix_rationale = EXCLUDED.fix_rationale,
       model_used = EXCLUDED.model_used
     RETURNING ${INSIGHT_COLUMNS}`,
    [
      findingId,
      generated.explanation,
      generated.impact,
      generated.fixed_code,
      generated.fix_rationale,
      generated.model_used,
    ]
  );

  return { insight: savedRes.rows[0], cached: false };
}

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

router.get(
  '/:id/ai',
  asyncHandler(async (req, res) => {
    const findingId = parseIdParam(req.params.id, 'finding ID');

    const findingRes = await pool.query('SELECT id FROM findings WHERE id = $1', [findingId]);
    if (findingRes.rows.length === 0) {
      throw new HttpError(404, 'Finding not found');
    }

    const { rows } = await pool.query(
      `SELECT ${INSIGHT_COLUMNS} FROM ai_insights WHERE finding_id = $1`,
      [findingId]
    );

    res.json({ insight: rows[0] || null });
  })
);

const handleGenerateAi = asyncHandler(async (req, res) => {
  const findingId = parseIdParam(req.params.id, 'finding ID');
  const result = await getOrCreateAiInsight(findingId);
  res.json(result);
});

router.post('/:id/ai/explain', handleGenerateAi);
router.post('/:id/ai/fix', handleGenerateAi);

export default router;
