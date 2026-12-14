import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Search, IndianRupee, CalendarDays, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface MonthSummary {
  id: string;
  monthNumber: number;
  collectionDate: string;
  status: string;
  expectedCollectionPaise: number;
  actualCollectionPaise: number;
  pendingPaise: number;
  shortfallPaise: number;
  commissionPaise: number;
  expectedPayoutPaise: number;
  payoutStatus: string;
  recipient: { id: string; memberCode: string; fullName: string } | null;
  installmentsGenerated?: boolean;
}

interface RegisterRow {
  installmentId: string;
  memberId: string;
  memberCode: string;
  fullName: string;
  mobile: string;
  hasReceivedPayout: boolean;
  requiredAmountPaise: number;
  paidAmountPaise: number;
  pendingAmountPaise: number;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'ADVANCE_PAID';
}

interface RegisterResponse {
  group: { id: string; name: string; durationMonths: number };
  month: MonthSummary;
  register: RegisterRow[];
}

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PAID', label: 'Fully Paid' },
  { key: 'PARTIAL', label: 'Partially Paid' },
  { key: 'UNPAID', label: 'Unpaid' },
  { key: 'ADVANCE_PAID', label: 'Advance Paid' },
];

export function CollectionsPage() {
  const { monthNumber: monthParam } = useParams<{ monthNumber?: string }>();
  const navigate = useNavigate();
  const activeMonth = monthParam ? Number(monthParam) : 1;

  const [monthsList, setMonthsList] = useState<MonthSummary[]>([]);
  const [data, setData] = useState<RegisterResponse | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadMonths = async () => {
    const res = await apiRequest<{ months: MonthSummary[] }>('/collections/months');
    setMonthsList(res.months);
  };

  const loadRegister = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      const res = await apiRequest<RegisterResponse>(
        `/collections/months/${activeMonth}?${qs.toString()}`
      );
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMonths();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRegister();
    }, 150);
    return () => clearTimeout(t);
  }, [activeMonth, search, statusFilter]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiRequest<RegisterResponse>(
        `/collections/months/${activeMonth}/generate`,
        { method: 'POST' }
      );
      setData(res);
      await loadMonths();
    } finally {
      setGenerating(false);
    }
  };

  const badgeForStatus = (status: RegisterRow['status']) => {
    if (status === 'PAID') return <StatusBadge variant="paid" label="Paid" />;
    if (status === 'ADVANCE_PAID') return <StatusBadge variant="advance" label="Advance Paid" />;
    if (status === 'PARTIAL') return <StatusBadge variant="partial" label="Partial" />;
    return <StatusBadge variant="unpaid" label="Unpaid" />;
  };

  return (
    <div className="space-y-5">
      {/* Header + Month Picker */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2942]">Monthly Collections</h1>
          <p className="text-sm text-[#475569]">
            {data?.group.name ?? 'Collection Register'} •{' '}
            {data ? formatDateDDMMYYYY(data.month.collectionDate) : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[#0f2942]" />
          <select
            value={activeMonth}
            onChange={(e) => navigate(`/collections/${e.target.value}`)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#0f2942] focus:border-[#0d9488] focus:outline-none"
          >
            {(monthsList.length > 0
              ? monthsList
              : Array.from({ length: 20 }, (_, i) => ({
                  monthNumber: i + 1,
                  collectionDate: '',
                }))
            ).map((m) => (
              <option key={m.monthNumber} value={m.monthNumber}>
                Month {m.monthNumber}
                {m.collectionDate ? ` (${formatDateDDMMYYYY(m.collectionDate)})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Month Summary Hero Card */}
      {data && (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <div className="text-xs text-[#475569]">Expected Collection</div>
              <div className="num-tabular mt-0.5 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(data.month.expectedCollectionPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Actual Collected</div>
              <div className="num-tabular mt-0.5 text-lg font-bold text-[#059669]">
                {formatINRFromPaise(data.month.actualCollectionPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Pending / Shortfall</div>
              <div className="num-tabular mt-0.5 text-lg font-bold text-[#e11d48]">
                {formatINRFromPaise(data.month.pendingPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Commission</div>
              <div className="num-tabular mt-0.5 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(data.month.commissionPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Expected Payout</div>
              <div className="num-tabular mt-0.5 text-lg font-bold text-[#0f2942]">
                {formatINRFromPaise(data.month.expectedPayoutPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Payout Recipient</div>
              <div className="mt-0.5 text-sm font-semibold text-[#0f172a]">
                {data.month.recipient ? data.month.recipient.fullName : 'Unassigned'}
              </div>
              <div className="mt-0.5">
                <StatusBadge
                  variant={data.month.payoutStatus === 'CONFIRMED' ? 'paid' : 'neutral'}
                  label={data.month.payoutStatus}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Status Filter Chips */}
      <div className="space-y-3 rounded-xl border border-[#e2e8f0] bg-white p-4">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search member by name, mobile, or MEM ID..."
            className="min-h-[44px] w-full rounded-lg border border-slate-300 pl-10 pr-4 text-sm focus:border-[#0d9488] focus:outline-none"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setStatusFilter(f.key)}
              className={`min-h-[44px] shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                statusFilter === f.key
                  ? 'bg-[#0f2942] text-white'
                  : 'border border-[#e2e8f0] bg-white text-[#475569] hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Register Content */}
      {loading ? (
        <div className="py-10 text-center text-sm text-[#475569]">Loading register...</div>
      ) : data && !data.month.installmentsGenerated ? (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-8 text-center">
          <p className="text-sm font-medium text-[#0f172a]">
            Installments for Month {activeMonth} have not been generated yet.
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Generate member installments to start recording collections for this month.
          </p>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#0d9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{generating ? 'Generating...' : `Generate Month ${activeMonth} Installments`}</span>
          </button>
        </div>
      ) : !data || data.register.length === 0 ? (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-8 text-center text-sm text-[#475569]">
          No members match your search or filter.
        </div>
      ) : (
        <>
          {/* Mobile Card List (Primary for smartphone collectors) */}
          <div className="space-y-3 sm:hidden">
            {data.register.map((row) => (
              <div
                key={row.installmentId}
                className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      to={`/members/${row.memberId}`}
                      className="text-base font-bold text-[#0f172a] hover:text-[#0d9488]"
                    >
                      {row.fullName}
                    </Link>
                    <div className="num-tabular text-xs text-[#475569]">
                      {row.memberCode} • {row.mobile}
                    </div>
                  </div>
                  {badgeForStatus(row.status)}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#f8fafc] p-2.5 text-center">
                  <div>
                    <div className="text-[11px] text-[#475569]">Required</div>
                    <div className="num-tabular text-sm font-bold text-[#0f2942]">
                      {formatINRFromPaise(row.requiredAmountPaise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#475569]">Paid</div>
                    <div className="num-tabular text-sm font-bold text-[#059669]">
                      {formatINRFromPaise(row.paidAmountPaise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#475569]">Pending</div>
                    <div className="num-tabular text-sm font-bold text-[#e11d48]">
                      {formatINRFromPaise(row.pendingAmountPaise)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <Link
                    to={`/payments?memberId=${row.memberId}&month=${activeMonth}`}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0d9488] px-4 text-sm font-semibold text-white"
                  >
                    <IndianRupee className="h-4 w-4" />
                    <span>Collect</span>
                  </Link>
                  <Link
                    to={`/members/${row.memberId}`}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#e2e8f0] px-4 text-sm font-semibold text-[#0f2942]"
                  >
                    Profile
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[#e2e8f0] bg-white sm:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold uppercase text-[#475569]">
                  <tr>
                    <th className="px-4 py-3.5">Member</th>
                    <th className="px-4 py-3.5">Required</th>
                    <th className="px-4 py-3.5">Paid</th>
                    <th className="px-4 py-3.5">Pending</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.register.map((row) => (
                    <tr key={row.installmentId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/members/${row.memberId}`}
                          className="font-semibold text-[#0f172a] hover:text-[#0d9488]"
                        >
                          {row.fullName}
                        </Link>
                        <div className="num-tabular text-xs text-[#475569]">
                          {row.memberCode} • {row.mobile}
                        </div>
                      </td>
                      <td className="num-tabular px-4 py-3.5 font-semibold text-[#0f2942]">
                        {formatINRFromPaise(row.requiredAmountPaise)}
                      </td>
                      <td className="num-tabular px-4 py-3.5 font-semibold text-[#059669]">
                        {formatINRFromPaise(row.paidAmountPaise)}
                      </td>
                      <td className="num-tabular px-4 py-3.5 font-semibold text-[#e11d48]">
                        {formatINRFromPaise(row.pendingAmountPaise)}
                      </td>
                      <td className="px-4 py-3.5">{badgeForStatus(row.status)}</td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          to={`/payments?memberId=${row.memberId}&month=${activeMonth}`}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0d9488] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <IndianRupee className="h-3.5 w-3.5" />
                          <span>Collect</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
