'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createProject, deleteProject, listProjects } from '@/lib/api';
import StatusBadge from '@/components/StatusBadge';

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');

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

  async function handleDelete(projectId) {
    setDeletingId(projectId);
    setDeleteError('');
    try {
      await deleteProject(projectId);
      setConfirmDeleteId(null);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
    } catch (err) {
      setDeleteError(err.message || 'Could not delete project.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Projects</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create a project container, upload a Node.js `.zip` archive for Semgrep scanning, or remove old projects.
        </p>
      </div>

      {/* Create Project Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
        <h2 className="text-base font-semibold text-slate-900">Create New Project</h2>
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
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              disabled={submitting}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="project-desc" className="block text-sm font-medium text-slate-700">
              Description (optional)
            </label>
            <div className="mt-1.5 flex gap-3">
              <input
                id="project-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Express REST service"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                disabled={submitting}
              />
              <button
                type="submit"
                disabled={submitting}
                className="shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-50"
              >
                {submitting ? 'Creating...' : 'Create Project'}
              </button>
            </div>
          </div>
        </form>
        {formError && <p className="mt-3 text-sm font-medium text-red-700">{formError}</p>}
      </section>

      {/* Project List */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">All Projects</h2>
          <span className="text-xs font-medium text-slate-500">{projects.length} total</span>
        </div>

        {deleteError && (
          <div className="border-b border-red-200 bg-red-50 px-6 py-3 text-sm text-red-700">
            {deleteError}
          </div>
        )}

        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6">
            <p className="text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={loadProjects}
              className="mt-3 rounded-md bg-red-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-800"
            >
              Retry
            </button>
          </div>
        ) : projects.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            No projects yet. Create one above to upload your first Node.js archive.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {projects.map((project) => {
              const isConfirming = confirmDeleteId === project.id;
              const isDeleting = deletingId === project.id;

              return (
                <div
                  key={project.id}
                  className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <Link href={`/projects/${project.id}`} className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 hover:text-blue-700">
                      {project.name}
                    </p>
                    <p className="truncate text-sm text-slate-500">
                      {project.description || 'No description'}
                    </p>
                  </Link>

                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-xs font-medium text-slate-600">
                      {project.scan_count || 0} scans
                    </span>

                    {project.latest_scan_status ? (
                      <StatusBadge value={project.latest_scan_status} />
                    ) : (
                      <span className="text-xs text-slate-400">No scans</span>
                    )}

                    <Link
                      href={`/projects/${project.id}`}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Open
                    </Link>

                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDelete(project.id)}
                          className="rounded-md bg-red-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                        >
                          {isDeleting ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError('');
                          setConfirmDeleteId(project.id);
                        }}
                        className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
