import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatDateDDMMYYYY } from '../utils/format';

interface ActivityItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  user: { name: string; email: string };
}

const CATEGORIES = [
  { key: 'ALL', label: 'All' },
  { key: 'PAYMENT', label: 'Payments' },
  { key: 'MEMBER', label: 'Members' },
  { key: 'PAYOUT', label: 'Payouts' },
  { key: 'REMINDER', label: 'Reminders' },
  { key: 'BHISHI_GROUP', label: 'Settings' },
];

export function ActivityPage() {
  const [category, setCategory] = useState('ALL');
  const [logs, setLogs] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ logs: ActivityItem[] }>(`/activity?category=${category}`)
      .then((res) => setLogs(res.logs))
      .finally(() => setLoading(false));
  }, [category]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2942]">Activity History</h1>
        <p className="text-sm text-[#475569]">
          Permanent, timestamped audit trail of financial and administrative actions
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            onClick={() => setCategory(c.key)}
            className={`min-h-[44px] shrink-0 rounded-lg px-4 text-xs font-semibold ${
              category === c.key
                ? 'bg-[#0f2942] text-white'
                : 'border border-[#e2e8f0] bg-white text-[#475569]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-[#e2e8f0] bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#475569]">Loading audit trail...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#475569]">No activity recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((log) => (
              <div key={log.id} className="flex items-start gap-3 p-4">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f0f4f8] text-[#0f2942]">
                  <History className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0f172a]">{log.action}</span>
                    <span className="num-tabular text-xs text-[#475569]">
                      {formatDateDDMMYYYY(log.createdAt)}{' '}
                      {new Date(log.createdAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#475569]">
                    {log.entityType} • By {log.user.name}
                  </div>
                  {log.metadata && (
                    <div className="mt-1.5 truncate rounded bg-[#f8fafc] px-2.5 py-1 font-mono text-[11px] text-[#475569]">
                      {JSON.stringify(log.metadata)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
