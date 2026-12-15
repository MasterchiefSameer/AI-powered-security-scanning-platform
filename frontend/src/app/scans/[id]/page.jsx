'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { getScan, getScanFindings } from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';
import FindingDetailDrawer from '@/components/FindingDetailDrawer';

function ScanResultsContent() {
  const { id } = useParams();

  const [scan, setScan] = useState(null);
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedFinding, setSelectedFinding] = useState(null);

  const loadScanAndFindings = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const scanData = await getScan(id);
        setScan(scanData.scan);

        if (scanData.scan.status === 'Completed') {
          const findingsData = await getScanFindings(id, {
            severity: severityFilter || undefined,
            status: statusFilter || undefined,
          });
          setFindings(findingsData.findings || []);
        }
      } catch (err) {
        setError(err.message || 'Could not load scan results.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id, severityFilter, statusFilter]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const scanData = await getScan(id);
        if (cancelled) return;
        setScan(scanData.scan);
        if (scanData.scan.status === 'Completed') {
          const findingsData = await getScanFindings(id, {
            severity: severityFilter || undefined,
            status: statusFilter || undefined,
          });
          if (!cancelled) setFindings(findingsData.findings || []);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load scan results.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, severityFilter, statusFilter]);

  // Poll every 2500ms while scan is Pending or Running
  useEffect(() => {
    if (!scan || (scan.status !== 'Pending' && scan.status !== 'Running')) {
      return undefined;
    }

    const timer = setInterval(() => {
      loadScanAndFindings({ silent: true });
    }, 2500);
    return () => clearInterval(timer);
  }, [scan, loadScanAndFindings]);

  function handleFindingUpdated(updatedFinding) {
    setFindings((prev) =>
      prev.map((item) => (item.id === updatedFinding.id ? { ...item, ...updatedFinding } : item))
    );
    setSelectedFinding((prev) => (prev?.id === updatedFinding.id ? { ...prev, ...updatedFinding } : prev));
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !scan) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <h1 className="text-lg font-semibold text-red-900">Unable to load scan</h1>
        <p className="mt-1 text-sm text-red-700">{error || 'Scan not found.'}</p>
        <button
          type="button"
          onClick={() => loadScanAndFindings()}
          className="mt-4 rounded-md bg-red-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-800"
        >
          Retry
        </button>
      </div>
    );
  }

  const isScanning = scan.status === 'Pending' || scan.status === 'Running';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <Link
          href={`/projects/${scan.project_id}`}
          className="text-sm font-medium text-blue-700 hover:underline"
        >
          ← {scan.project_name}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Scan #{scan.id}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Started {new Date(scan.created_at).toLocaleString()}
              {scan.completed_at
                ? ` · Completed ${new Date(scan.completed_at).toLocaleString()}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-slate-700">
              {scan.total_findings} findings
            </span>
            <StatusBadge value={scan.status} />
          </div>
        </div>
      </div>

      {/* Live Scan Status Banner */}
      {isScanning && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-5">
          <p className="text-sm font-medium text-blue-900">
            Scan is {scan.status.toLowerCase()}...
          </p>
          <p className="mt-1 text-xs text-blue-700">
            Semgrep is analyzing your archive in the background. This page refreshes automatically every 2.5 seconds.
          </p>
        </div>
      )}

      {/* Failed Banner */}
      {scan.status === 'Failed' && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-5">
          <h2 className="text-sm font-semibold text-red-900">Scan Failed</h2>
          <p className="mt-1 text-sm text-red-700">
            {scan.error_message || 'An unexpected error occurred while running Semgrep.'}
          </p>
        </div>
      )}

      {/* Findings Table */}
      {scan.status === 'Completed' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-slate-900">Detected Findings</h2>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
              >
                <option value="">All Severities</option>
                <option value="Error">Error</option>
                <option value="Warning">Warning</option>
                <option value="Info">Info</option>
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
              >
                <option value="">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Resolved">Resolved</option>
                <option value="Ignored">Ignored</option>
              </select>
            </div>
          </div>

          {findings.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              {severityFilter || statusFilter
                ? 'No findings match the selected filters.'
                : 'No vulnerabilities detected by Semgrep in this archive.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Severity</th>
                    <th className="px-6 py-3">Title</th>
                    <th className="px-6 py-3">Location</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {findings.map((finding) => (
                    <tr
                      key={finding.id}
                      onClick={() => setSelectedFinding(finding)}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="px-6 py-3.5">
                        <StatusBadge value={finding.severity} />
                      </td>
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900">{finding.title}</p>
                        <p className="font-mono text-xs text-slate-500">{finding.rule_id}</p>
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-700">
                        {finding.file_path}:{finding.line_number}
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusBadge value={finding.status} />
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <span className="font-medium text-blue-700">Inspect</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <FindingDetailDrawer
        key={selectedFinding?.id || 'closed'}
        finding={selectedFinding}
        onClose={() => setSelectedFinding(null)}
        onStatusUpdated={handleFindingUpdated}
      />
    </div>
  );
}

export default function ScanResultsPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />}>
      <ScanResultsContent />
    </Suspense>
  );
}
