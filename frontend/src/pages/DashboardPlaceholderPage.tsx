import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface ActiveGroup {
  id: string;
  name: string;
  totalMembers: number;
  durationMonths: number;
  basicInstallmentPaise: number;
  additionalContributionPaise: number;
  collectorCommissionPaise: number;
  startDate: string;
  _count?: { members: number; months: number };
}

export function DashboardPlaceholderPage() {
  const [group, setGroup] = useState<ActiveGroup | null>(null);

  useEffect(() => {
    apiRequest<{ group: ActiveGroup | null }>('/groups/active')
      .then((res) => setGroup(res.group))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Dashboard</h1>
        <p className="text-sm text-slate-500">
          Phase 1 Foundation active — MySQL database & collector authentication connected
        </p>
      </div>

      {group ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="text-xs font-medium text-slate-500">Active Collection Group</div>
            <div className="mt-1 text-base font-bold text-navy-900">{group.name}</div>
          </div>
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="text-xs font-medium text-slate-500">Enrolled Members</div>
            <div className="mt-1 text-2xl font-bold text-teal-700">
              {group._count?.members ?? 0} / {group.totalMembers}
            </div>
          </div>
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="text-xs font-medium text-slate-500">Basic Installment</div>
            <div className="mt-1 text-2xl font-bold text-navy-900">
              {formatINRFromPaise(group.basicInstallmentPaise)}
            </div>
          </div>
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="text-xs font-medium text-slate-500">Starting Date</div>
            <div className="mt-1 text-2xl font-bold text-navy-900">
              {formatDateDDMMYYYY(group.startDate)}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-white p-6 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
          No active collection group found.
        </div>
      )}
    </div>
  );
}
