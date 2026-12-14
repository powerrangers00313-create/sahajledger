import { useEffect, useState } from 'react';
import { FileText, FileSpreadsheet, FileDown } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

type ReportTab = 'daily' | 'monthly' | 'member' | 'group';

interface MemberOption {
  id: string;
  memberCode: string;
  fullName: string;
}

export function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>('daily');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [monthNumber, setMonthNumber] = useState(1);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [memberId, setMemberId] = useState('');

  const [reportData, setReportData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest<{ members: MemberOption[] }>('/members?filter=all')
      .then((res) => {
        setMembers(res.members);
        if (res.members.length > 0 && !memberId) {
          setMemberId(res.members[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if (tab === 'daily') {
          setReportData(await apiRequest(`/reports/daily?date=${date}`));
        } else if (tab === 'monthly') {
          setReportData(await apiRequest(`/reports/monthly/${monthNumber}`));
        } else if (tab === 'member' && memberId) {
          setReportData(await apiRequest(`/reports/member/${memberId}`));
        } else if (tab === 'group') {
          setReportData(await apiRequest('/reports/group'));
        }
      } catch {
        setReportData(null);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [tab, date, monthNumber, memberId]);

  const exportUrl = (format: 'pdf' | 'xlsx' | 'csv') => {
    if (tab === 'daily') return `/api/reports/daily/export?date=${date}&format=${format}`;
    if (tab === 'monthly') return `/api/reports/monthly/${monthNumber}/export?format=${format}`;
    if (tab === 'member') return `/api/reports/member/${memberId}/export?format=${format}`;
    return `/api/reports/group/export?format=${format}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2942]">Financial Reports</h1>
        <p className="text-sm text-[#475569]">
          Daily, monthly, member-wise, and group summaries in PDF, Excel, and CSV
        </p>
      </div>

      {/* Report Type Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { key: 'daily', label: 'Daily Summary' },
            { key: 'monthly', label: 'Monthly Report' },
            { key: 'member', label: 'Member Statement' },
            { key: 'group', label: 'Overall Group' },
          ] as Array<{ key: ReportTab; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-[44px] shrink-0 rounded-lg px-4 text-xs font-semibold ${
              tab === t.key
                ? 'bg-[#0f2942] text-white'
                : 'border border-[#e2e8f0] bg-white text-[#475569]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Parameter & Export Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {tab === 'daily' && (
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm font-medium"
            />
          )}
          {tab === 'monthly' && (
            <select
              value={monthNumber}
              onChange={(e) => setMonthNumber(Number(e.target.value))}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-[#0f2942]"
            >
              {Array.from({ length: 20 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Month {m}
                </option>
              ))}
            </select>
          )}
          {tab === 'member' && (
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-[#0f2942]"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.memberCode})
                </option>
              ))}
            </select>
          )}
          {tab === 'group' && (
            <span className="text-sm font-semibold text-[#0f2942]">
              All 20 Months Financial Summary
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <a
            href={exportUrl('pdf')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#0f2942] px-3 text-xs font-semibold text-white"
          >
            <FileText className="h-4 w-4" />
            <span>PDF</span>
          </a>
          <a
            href={exportUrl('xlsx')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#0d9488] px-3 text-xs font-semibold text-white"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Excel</span>
          </a>
          <a
            href={exportUrl('csv')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3 text-xs font-semibold text-[#0f2942]"
          >
            <FileDown className="h-4 w-4" />
            <span>CSV</span>
          </a>
        </div>
      </div>

      {/* Preview Body */}
      {loading ? (
        <div className="py-10 text-center text-sm text-[#475569]">Loading report...</div>
      ) : !reportData ? null : tab === 'daily' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Total Today</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#059669]">
                {formatINRFromPaise(reportData.totalCollectedTodayPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Cash</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(reportData.cashPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">UPI</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(reportData.upiPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Bank Transfer</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(reportData.bankPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Transactions</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {reportData.totalTransactions} ({reportData.membersPaidCount} members)
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Remaining Target</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#e11d48]">
                {formatINRFromPaise(reportData.remainingTargetPaise)}
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'monthly' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Expected Collection</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
              {formatINRFromPaise(reportData.expectedCollectionPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Actual Collection</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#059669]">
              {formatINRFromPaise(reportData.actualCollectionPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Pending / Shortfall</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#e11d48]">
              {formatINRFromPaise(reportData.pendingAmountPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Expected Payout</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
              {formatINRFromPaise(reportData.expectedPayoutPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Paid / Partial / Unpaid</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
              {reportData.paidCount} / {reportData.partialCount} / {reportData.unpaidCount}
            </div>
          </div>
        </div>
      ) : tab === 'member' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Total Contributed</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#059669]">
              {formatINRFromPaise(reportData.totalContributionsPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Pending Balance</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#e11d48]">
              {formatINRFromPaise(reportData.pendingBalancePaise)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Advance Balance</div>
            <div className="num-tabular mt-1 text-lg font-bold text-sky-700">
              {formatINRFromPaise(reportData.advanceBalancePaise)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
            <div className="text-xs text-[#475569]">Payout Received</div>
            <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
              {reportData.payoutReceivedPaise
                ? formatINRFromPaise(reportData.payoutReceivedPaise)
                : 'Not Received'}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Total Expected</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(reportData.totalExpectedCollectionPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Total Collected</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#059669]">
                {formatINRFromPaise(reportData.totalActualCollectionPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Total Payouts</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(reportData.totalPayoutsPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Commission Earned</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(reportData.totalCommissionEarnedPaise)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <div className="text-xs text-[#475569]">Completed Months</div>
              <div className="num-tabular mt-1 text-lg font-bold text-[#0f2942]">
                {reportData.completedMonths} /{' '}
                {reportData.completedMonths + reportData.remainingMonths}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold text-[#475569]">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Expected</th>
                    <th className="px-4 py-3">Actual</th>
                    <th className="px-4 py-3">Payout Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportData.monthRows.map((m: any) => (
                    <tr key={m.monthNumber}>
                      <td className="px-4 py-2.5 font-semibold">Month {m.monthNumber}</td>
                      <td className="num-tabular px-4 py-2.5 text-[#475569]">
                        {formatDateDDMMYYYY(m.collectionDate)}
                      </td>
                      <td className="num-tabular px-4 py-2.5">
                        {formatINRFromPaise(m.expectedCollectionPaise)}
                      </td>
                      <td className="num-tabular px-4 py-2.5 text-[#059669]">
                        {formatINRFromPaise(m.actualCollectionPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-semibold text-[#475569]">
                        {m.payoutStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
