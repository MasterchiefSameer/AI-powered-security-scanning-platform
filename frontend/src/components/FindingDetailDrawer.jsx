'use client';

import { useEffect, useState } from 'react';
import { explainFinding, getFindingAi, updateFindingStatus } from '@/lib/api';
import StatusBadge from './StatusBadge';

export default function FindingDetailDrawer({ finding, onClose, onStatusUpdated }) {
  const [status, setStatus] = useState(finding?.status || 'Open');
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState('');

  const [insight, setInsight] = useState(null);
  const [aiLoading, setAiLoading] = useState(Boolean(finding));
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    if (!finding) return undefined;
    let cancelled = false;
    getFindingAi(finding.id)
      .then((data) => {
        if (!cancelled) setInsight(data.insight || null);
      })
      .catch((err) => {
        if (!cancelled) setAiError(err.message || 'Could not load AI insight.');
      })
      .finally(() => {
        if (!cancelled) setAiLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [finding]);

  if (!finding) return null;

  async function handleStatusChange(nextStatus) {
    setStatus(nextStatus);
    setSavingStatus(true);
    setStatusError('');
    try {
      const { finding: updated } = await updateFindingStatus(finding.id, nextStatus);
      onStatusUpdated?.(updated);
    } catch (err) {
      setStatus(finding.status);
      setStatusError(err.message || 'Failed to update status.');
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleGenerateAi() {
    setAiLoading(true);
    setAiError('');
    try {
      const data = await explainFinding(finding.id);
      setInsight(data.insight);
    } catch (err) {
      setAiError(err.message || 'AI unavailable, retry');
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]">
      <div
        className="flex h-full w-full max-w-3xl flex-col bg-white text-slate-900 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Finding details"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={finding.severity} />
              <StatusBadge value={status} />
            </div>
            <h2 className="mt-2 text-lg font-semibold text-slate-900">{finding.title}</h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              {finding.file_path}:{finding.line_number} · {finding.rule_id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Semgrep Description + Triage */}
          <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Semgrep Finding
                </h3>
                <p className="mt-1 text-sm text-slate-800">{finding.description}</p>
              </div>
              <div className="shrink-0">
                <label htmlFor="finding-triage" className="block text-xs font-medium text-slate-600">
                  Triage Status
                </label>
                <select
                  id="finding-triage"
                  value={status}
                  disabled={savingStatus}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="mt-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Open">Open</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Ignored">Ignored</option>
                </select>
              </div>
            </div>
            {statusError && <p className="mt-2 text-xs text-red-700">{statusError}</p>}
          </section>

          {/* AI Disclaimer */}
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
            AI-generated explanation &amp; fix — requires human review before applying.
          </div>

          {/* AI Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">AI Security Analysis</h3>
              {!insight && !aiLoading && (
                <button
                  type="button"
                  onClick={handleGenerateAi}
                  className="rounded-md bg-blue-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-800"
                >
                  Generate AI Explanation &amp; Fix
                </button>
              )}
            </div>

            {aiLoading && (
              <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
                <div className="h-16 animate-pulse rounded bg-slate-100" />
                <div className="h-24 animate-pulse rounded bg-slate-100" />
              </div>
            )}

            {aiError && !aiLoading && (
              <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-red-800">{aiError}</p>
                <button
                  type="button"
                  onClick={handleGenerateAi}
                  className="shrink-0 rounded-md bg-red-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-800"
                >
                  AI unavailable, retry
                </button>
              </div>
            )}

            {insight && !aiLoading && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Explanation
                    </h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                      {insight.explanation}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Security Impact
                    </h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                      {insight.impact}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Fix Rationale
                  </h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                    {insight.fix_rationale}
                  </p>
                  {insight.model_used && (
                    <p className="mt-2 text-xs text-slate-400">Model: {insight.model_used}</p>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Before / After Code Diff */}
          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">
              {insight ? 'Before / After Code Comparison' : 'Vulnerable Code Snippet'}
            </h3>
            <div className={`grid grid-cols-1 gap-4 ${insight ? 'lg:grid-cols-2' : ''}`}>
              <div className="overflow-hidden rounded-lg border border-red-200">
                <div className="border-b border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800">
                  Before (Detected)
                </div>
                <pre className="overflow-x-auto bg-slate-950 p-3.5 font-mono text-xs leading-5 text-slate-100">
                  {finding.code_snippet || '// No snippet captured'}
                </pre>
              </div>

              {insight && (
                <div className="overflow-hidden rounded-lg border border-emerald-200">
                  <div className="border-b border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    After (Suggested Fix)
                  </div>
                  <pre className="overflow-x-auto bg-slate-950 p-3.5 font-mono text-xs leading-5 text-emerald-100">
                    {insight.fixed_code}
                  </pre>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
