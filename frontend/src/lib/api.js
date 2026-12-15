const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    cache: 'no-store',
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }

  return data;
}

export function getDashboardStats() {
  return apiFetch('/api/dashboard/stats');
}

export function listProjects() {
  return apiFetch('/api/projects');
}

export function createProject(payload) {
  return apiFetch('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function getProject(projectId) {
  return apiFetch(`/api/projects/${projectId}`);
}

export function deleteProject(projectId) {
  return apiFetch(`/api/projects/${projectId}`, {
    method: 'DELETE',
  });
}

export function uploadProjectScan(projectId, file) {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch(`/api/projects/${projectId}/scans`, {
    method: 'POST',
    body: formData,
  });
}

export function getScan(scanId) {
  return apiFetch(`/api/scans/${scanId}`);
}

export function getScanFindings(scanId, { severity, status } = {}) {
  const params = new URLSearchParams();
  if (severity) params.set('severity', severity);
  if (status) params.set('status', status);
  const qs = params.toString();
  return apiFetch(`/api/scans/${scanId}/findings${qs ? `?${qs}` : ''}`);
}

export function updateFindingStatus(findingId, status) {
  return apiFetch(`/api/findings/${findingId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
}

export function getFindingAi(findingId) {
  return apiFetch(`/api/findings/${findingId}/ai`);
}

export function explainFinding(findingId) {
  return apiFetch(`/api/findings/${findingId}/ai/explain`, {
    method: 'POST',
  });
}

export function fixFinding(findingId) {
  return apiFetch(`/api/findings/${findingId}/ai/fix`, {
    method: 'POST',
  });
}
