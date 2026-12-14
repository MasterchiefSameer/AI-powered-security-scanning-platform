'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { getDashboardStats } from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getDashboardStats();
      setStats(data);
    } catch (err) {
      setError(err.message || 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getDashboardStats()
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load dashboard metrics.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <h1 className="text-lg font-semibold text-red-900">Unable to load dashboard</h1>
        <p className="mt-1 text-sm text-red-700">{error}</p>
        <button
          type="button"
          onClick={loadStats}
          className="mt-4 rounded-md bg-red-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-800"
        >
          Retry
        </button>
      </div>
    );
  }

  const { totals, severity_breakdown: severity, recent_scans: recentScans, recent_findings: recentFindings } = stats;
  const totalSeverity = (severity.Error || 0) + (severity.Warning || 0) + (severity.Info || 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Security Overview</h1>
          <p className="mt-1 text-sm text-slate-600">
            Static analysis metrics across uploaded Node.js projects.
          </p>
        </div>
        <Link
          href="/projects"
          className="inline-flex items-center justify-center rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
        >
          Manage Projects
        </Link>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-600">Total Projects</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{totals.projects}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-600">Total Scans</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{totals.scans}</p>
          <p className="mt-1 text-xs text-slate-500">
            {totals.completed_scans} completed, {totals.failed_scans} failed
            {totals.active_scans > 0 ? `, ${totals.active_scans} active` : ''}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-600">Total Findings</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{totals.total_findings}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-600">Open Vulnerabilities</p>
          <p className="mt-2 text-3xl font-semibold text-rose-700">{totals.open_findings}</p>
        </div>
      </section>

      {/* Severity Breakdown */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">Severity Breakdown</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-md border border-red-200 bg-red-50/60 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-red-800">Error (High)</span>
              <span className="text-xl font-semibold text-red-900">{severity.Error}</span>
            </div>
          </div>
          <div className="rounded-md border border-amber-200 bg-amber-50/60 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-amber-800">Warning (Medium)</span>
              <span className="text-xl font-semibold text-amber-900">{severity.Warning}</span>
            </div>
          </div>
          <div className="rounded-md border border-sky-200 bg-sky-50/60 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-sky-800">Info (Low)</span>
              <span className="text-xl font-semibold text-sky-900">{severity.Info}</span>
            </div>
          </div>
        </div>

        {totalSeverity > 0 && (
          <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="bg-red-600"
              style={{ width: `${(severity.Error / totalSeverity) * 100}%` }}
            />
            <div
              className="bg-amber-500"
              style={{ width: `${(severity.Warning / totalSeverity) * 100}%` }}
            />
            <div
              className="bg-sky-500"
              style={{ width: `${(severity.Info / totalSeverity) * 100}%` }}
            />
          </div>
        )}
      </section>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Scans</h2>
          </div>
          {recentScans.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">
              No scans yet.{' '}
              <Link href="/projects" className="font-medium text-blue-700 hover:underline">
                Create a project and upload a .zip archive
              </Link>{' '}
              to run your first scan.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentScans.map((scan) => (
                <div key={scan.id} className="flex items-center justify-between px-5 py-3.5">
                  <div className="min-w-0">
                    <Link
                      href={`/scans/${scan.id}`}
                      className="block truncate text-sm font-medium text-slate-900 hover:text-blue-700"
                    >
                      {scan.project_name} — Scan #{scan.id}
                    </Link>
                    <p className="text-xs text-slate-500">{formatDate(scan.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-600">{scan.total_findings} findings</span>
                    <StatusBadge value={scan.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Findings</h2>
          </div>
          {recentFindings.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">
              No vulnerabilities recorded yet. Completed scans will list detected issues here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentFindings.map((finding) => (
                <Link
                  key={finding.id}
                  href={`/scans/${finding.scan_id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{finding.title}</p>
                    <p className="truncate font-mono text-xs text-slate-500">
                      {finding.project_name} · {finding.file_path}:{finding.line_number}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge value={finding.severity} />
                    <StatusBadge value={finding.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
