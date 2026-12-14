const STYLES = {
  // Scan statuses
  Pending: 'bg-slate-100 text-slate-700 border-slate-200',
  Running: 'bg-blue-50 text-blue-700 border-blue-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Failed: 'bg-red-50 text-red-700 border-red-200',

  // Finding severities
  Error: 'bg-red-50 text-red-700 border-red-200',
  Warning: 'bg-amber-50 text-amber-800 border-amber-200',
  Info: 'bg-sky-50 text-sky-700 border-sky-200',

  // Triage statuses
  Open: 'bg-rose-50 text-rose-700 border-rose-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Ignored: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function StatusBadge({ value }) {
  const style = STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      {(value === 'Pending' || value === 'Running') && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
      )}
      {value}
    </span>
  );
}
