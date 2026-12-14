import { useEffect, useState } from 'react';
import { Download, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface GroupData {
  id: string;
  name: string;
  totalMembers: number;
  durationMonths: number;
  basicInstallmentPaise: number;
  additionalContributionPaise: number;
  collectorCommissionPaise: number;
  startDate: string;
  collectionDay: number;
  _count?: { members: number; months: number };
}

interface BackupRecord {
  id: string;
  fileName: string;
  checksum: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
}

interface ReconciliationResult {
  reconciled: boolean;
  checkedAt: string;
  checks: Array<{
    name: string;
    passed: boolean;
    expectedPaise: number;
    actualPaise: number;
  }>;
}

export function SettingsPage() {
  const [group, setGroup] = useState<GroupData | null>(null);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [recon, setRecon] = useState<ReconciliationResult | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = async () => {
    const [gRes, bRes] = await Promise.all([
      apiRequest<{ group: GroupData | null }>('/groups/active'),
      apiRequest<{ records: BackupRecord[] }>('/backup'),
    ]);
    setGroup(gRes.group);
    setBackups(bRes.records);
  };

  useEffect(() => {
    void loadData().catch(() => {});
  }, []);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setMessage('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    }
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{
        record: BackupRecord;
        checksum: string;
        backup: Record<string, unknown>;
      }>('/backup/create', { method: 'POST' });

      const blob = new Blob([JSON.stringify(res.backup, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.record.fileName;
      a.click();
      URL.revokeObjectURL(url);
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<ReconciliationResult>('/backup/reconcile');
      setRecon(res);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2942]">Settings</h1>
        <p className="text-sm text-[#475569]">
          Collection group configuration, backups, reconciliation, and security
        </p>
      </div>

      {group && (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-[#0f2942]">Active Collection Group</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs text-[#475569]">Group Name</div>
              <div className="font-semibold text-[#0f172a]">{group.name}</div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Enrolled / Target</div>
              <div className="num-tabular font-semibold text-[#0f172a]">
                {group._count?.members ?? 0} / {group.totalMembers}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Basic Installment</div>
              <div className="num-tabular font-semibold text-[#0f172a]">
                {formatINRFromPaise(group.basicInstallmentPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Additional Contribution</div>
              <div className="num-tabular font-semibold text-[#0f172a]">
                {formatINRFromPaise(group.additionalContributionPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Collector Commission</div>
              <div className="num-tabular font-semibold text-[#0f172a]">
                {formatINRFromPaise(group.collectorCommissionPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Starting Date</div>
              <div className="num-tabular font-semibold text-[#0f172a]">
                {formatDateDDMMYYYY(group.startDate)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Collection Day</div>
              <div className="font-semibold text-[#0f172a]">
                {group.collectionDay}th of every month
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Duration</div>
              <div className="num-tabular font-semibold text-[#0f172a]">
                {group.durationMonths} months
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Backup & Financial Reconciliation */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-[#0f2942]">Database Backup</h2>
          <p className="mt-1 text-xs text-[#475569]">
            Download a SHA-256 verified JSON snapshot of all group records.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={handleCreateBackup}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0d9488] px-4 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Create & Download Backup</span>
          </button>

          {backups.length > 0 && (
            <div className="mt-4 divide-y divide-slate-100 text-xs">
              {backups.slice(0, 4).map((b) => (
                <div key={b.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-semibold text-[#0f172a]">{b.fileName}</div>
                    <div className="font-mono text-[10px] text-[#475569]">
                      SHA256: {b.checksum.slice(0, 16)}...
                    </div>
                  </div>
                  <span className="num-tabular text-[#475569]">
                    {formatDateDDMMYYYY(b.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-[#0f2942]">Financial Reconciliation</h2>
          <p className="mt-1 text-xs text-[#475569]">
            Verify that payments, allocations, advances, and payouts match to the exact paise.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={handleReconcile}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0f2942] px-4 text-sm font-semibold text-white hover:bg-[#142d4c] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Run Reconciliation Check</span>
          </button>

          {recon && (
            <div className="mt-4 space-y-2">
              {recon.checks.map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-[#f8fafc] px-3 py-2 text-xs"
                >
                  <span className="font-medium text-[#0f172a]">{c.name}</span>
                  {c.passed ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#059669]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>PASS</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#e11d48]">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>MISMATCH</span>
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Change Password */}
      <div className="max-w-lg rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-[#0f2942]">Change Password</h2>
        {message && (
          <div className="mt-3 rounded-lg bg-[#ecfdf5] px-3 py-2 text-sm text-[#059669]">
            {message}
          </div>
        )}
        {error && (
          <div className="mt-3 rounded-lg bg-[#fff1f2] px-3 py-2 text-sm text-[#e11d48]">
            {error}
          </div>
        )}
        <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0f172a]">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0f172a]">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-lg bg-[#0f2942] px-4 text-sm font-semibold text-white hover:bg-[#142d4c]"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}
