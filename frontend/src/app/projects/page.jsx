'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createProject, listProjects } from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listProjects();
      setProjects(data.projects || []);
    } catch (err) {
      setError(err.message || 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    listProjects()
      .then((data) => {
        if (!cancelled) setProjects(data.projects || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load projects.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Project name is required.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      await createProject({ name: name.trim(), description: description.trim() });
      setName('');
      setDescription('');
      await loadProjects();
    } catch (err) {
      setFormError(err.message || 'Could not create project.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Projects</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create a project container and upload Node.js `.zip` archives for Semgrep analysis.
        </p>
      </div>

      {/* Create Project Form */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">New Project</h2>
        <form onSubmit={handleCreate} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="project-name" className="block text-sm font-medium text-slate-700">
              Project Name
            </label>
            <input
              id="project-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. payments-api"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              disabled={submitting}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="project-desc" className="block text-sm font-medium text-slate-700">
              Description (optional)
            </label>
            <div className="mt-1 flex gap-3">
              <input
                id="project-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Express REST service"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                disabled={submitting}
              />
              <button
                type="submit"
                disabled={submitting}
                className="shrink-0 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {submitting ? 'Creating...' : 'Create Project'}
              </button>
            </div>
          </div>
        </form>
        {formError && <p className="mt-3 text-sm text-red-700">{formError}</p>}
      </section>

      {/* Project List */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">All Projects</h2>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6">
            <p className="text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={loadProjects}
              className="mt-3 rounded-md bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800"
            >
              Retry
            </button>
          </div>
        ) : projects.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No projects yet. Create one above to upload your first Node.js archive.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {projects.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="flex flex-col gap-2 px-6 py-4 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{project.name}</p>
                  <p className="truncate text-sm text-slate-500">
                    {project.description || 'No description'}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <span className="text-slate-600">{project.scan_count || 0} scans</span>
                  {project.latest_scan_status ? (
                    <StatusBadge value={project.latest_scan_status} />
                  ) : (
                    <span className="text-xs text-slate-400">No scans</span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
