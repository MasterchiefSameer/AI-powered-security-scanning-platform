'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { getProject, uploadProjectScan } from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';

function ProjectDetailContent() {
  const { id } = useParams();
  const router = useRouter();

  const [project, setProject] = useState(null);
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const loadProject = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await getProject(id);
      setProject(data.project);
      setScans(data.scans || []);
    } catch (err) {
      setError(err.message || 'Could not load project details.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    getProject(id)
      .then((data) => {
        if (!cancelled) {
          setProject(data.project);
          setScans(data.scans || []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load project details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Poll every 2500ms while any scan is Pending or Running
  useEffect(() => {
    const hasActiveScan = scans.some((s) => s.status === 'Pending' || s.status === 'Running');
    if (!hasActiveScan) return undefined;

    const timer = setInterval(() => {
      loadProject({ silent: true });
    }, 2500);
    return () => clearInterval(timer);
  }, [scans, loadProject]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Select a .zip archive to scan.');
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith('.zip')) {
      setUploadError('Only .zip archives are supported.');
      return;
    }

    setUploading(true);
    setUploadError('');
    try {
      const { scan } = await uploadProjectScan(id, selectedFile);
      setSelectedFile(null);
      router.push(`/scans/${scan.id}`);
    } catch (err) {
      setUploadError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="h-40 animate-pulse rounded-lg border border-slate-200 bg-white" />
        <div className="h-56 animate-pulse rounded-lg border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <h1 className="text-lg font-semibold text-red-900">Project unavailable</h1>
        <p className="mt-1 text-sm text-red-700">{error || 'Project not found.'}</p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => loadProject()}
            className="rounded-md bg-red-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-800"
          >
            Retry
          </button>
          <Link
            href="/projects"
            className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Back to Projects
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2">
        <Link href="/projects" className="text-sm font-medium text-blue-700 hover:underline">
          ← All Projects
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{project.name}</h1>
        {project.description && <p className="text-sm text-slate-600">{project.description}</p>}
      </div>

      {/* Upload .zip Archive */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">Start New Security Scan</h2>
        <p className="mt-1 text-sm text-slate-600">
          Upload a `.zip` archive of your Node.js project (max 25 MB). Scans run asynchronously with Semgrep.
        </p>

        <form onSubmit={handleUpload} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => {
              setSelectedFile(e.target.files?.[0] || null);
              setUploadError('');
            }}
            disabled={uploading}
            className="block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-slate-100 file:px-3.5 file:py-2 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-200"
          />
          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="shrink-0 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {uploading ? 'Uploading...' : 'Upload & Scan'}
          </button>
        </form>
        {uploadError && <p className="mt-3 text-sm text-red-700">{uploadError}</p>}
      </section>

      {/* Scan History */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Scan History</h2>
        </div>

        {scans.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No scans yet. Upload a `.zip` archive above to run Semgrep.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-6 py-3">Scan</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Findings</th>
                  <th className="px-6 py-3">Started</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scans.map((scan) => (
                  <tr key={scan.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-medium text-slate-900">#{scan.id}</td>
                    <td className="px-6 py-3.5">
                      <StatusBadge value={scan.status} />
                      {scan.status === 'Failed' && scan.error_message && (
                        <p className="mt-1 text-xs text-red-700">{scan.error_message}</p>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-slate-700">{scan.total_findings}</td>
                    <td className="px-6 py-3.5 text-slate-500">
                      {new Date(scan.created_at).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        href={`/scans/${scan.id}`}
                        className="font-medium text-blue-700 hover:underline"
                      >
                        View Results
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function ProjectDetailPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />}>
      <ProjectDetailContent />
    </Suspense>
  );
}
