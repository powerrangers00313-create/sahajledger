import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserPlus,
  IndianRupee,
  CalendarDays,
  Wallet,
  FileBarChart2,
  Users,
  CheckCircle2,
  Clock,
  AlertCircle,
  Award,
  Bell,
  ArrowUpRight,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface DashboardSummary {
  group: {
    id: string;
    name: string;
    durationMonths: number;
  };
  cards: {
    totalMembers: number;
    currentMonthNumber: number;
    currentCollectionDate: string;
    expectedCollectionPaise: number;
    actualCollectionPaise: number;
    totalPendingPaise: number;
    fullyPaidMembers: number;
    partiallyPaidMembers: number;
    unpaidMembers: number;
    confirmedRecipients: number;
    upcomingPayoutPaise: number;
    totalCommissionEarnedPaise: number;
  };
  upcomingPayout: {
    monthNumber: number;
    expectedAmountPaise: number;
    status: string;
    recipient: { id: string; memberCode: string; fullName: string } | null;
  };
  membersRequiringReminders: Array<{
    memberId: string;
    memberCode: string;
    fullName: string;
    mobile: string;
    pendingAmountPaise: number;
    status: string;
  }>;
  recentTransactions: Array<{
    id: string;
    type: string;
    amountPaise: number;
    description: string;
    occurredAt: string;
    member: { id: string; memberCode: string; fullName: string } | null;
  }>;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<DashboardSummary>('/dashboard/summary')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#475569]">Loading dashboard...</div>;
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#475569]">
        No active collection group found.
      </div>
    );
  }

  const { cards, group, upcomingPayout, membersRequiringReminders, recentTransactions } = data;
  const progressPct =
    cards.expectedCollectionPaise > 0
      ? Math.min(100, Math.round((cards.actualCollectionPaise / cards.expectedCollectionPaise) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#0f2942]">Dashboard</h1>
            <span className="rounded-full border border-[#e2e8f0] bg-white px-3 py-1 text-xs font-semibold text-[#0f2942]">
              {group.name}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#475569]">
            Month {cards.currentMonthNumber} of {group.durationMonths} • Collection Date:{' '}
            <span className="num-tabular font-medium text-[#0f172a]">
              {formatDateDDMMYYYY(cards.currentCollectionDate)}
            </span>
          </p>
        </div>

        <Link
          to="/payments"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#0d9488] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
        >
          <IndianRupee className="h-4 w-4" />
          <span>Record Payment</span>
        </Link>
      </div>

      {/* Monthly Collection Progress Hero Card */}
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Month {cards.currentMonthNumber} Collection Overview
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-6">
              <div>
                <div className="text-xs text-[#475569]">Actual Collected</div>
                <div className="num-tabular text-2xl font-bold text-[#059669]">
                  {formatINRFromPaise(cards.actualCollectionPaise)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Expected Collection</div>
                <div className="num-tabular text-xl font-bold text-[#0f2942]">
                  {formatINRFromPaise(cards.expectedCollectionPaise)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Total Pending</div>
                <div className="num-tabular text-xl font-bold text-[#e11d48]">
                  {formatINRFromPaise(cards.totalPendingPaise)}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 lg:min-w-[260px]">
            <div className="flex items-center justify-between text-xs text-[#475569]">
              <span>Upcoming Payout (Month {upcomingPayout.monthNumber})</span>
              <StatusBadge
                variant={upcomingPayout.status === 'CONFIRMED' ? 'paid' : 'neutral'}
                label={upcomingPayout.status}
              />
            </div>
            <div className="num-tabular mt-1 text-xl font-bold text-[#0f2942]">
              {formatINRFromPaise(upcomingPayout.expectedAmountPaise)}
            </div>
            <div className="mt-0.5 text-xs text-[#475569]">
              Recipient:{' '}
              <span className="font-medium text-[#0f172a]">
                {upcomingPayout.recipient ? upcomingPayout.recipient.fullName : 'Not assigned yet'}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#475569]">
            <span>Collection Progress</span>
            <span className="num-tabular font-semibold text-[#0f172a]">{progressPct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#0d9488] transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Financial Summary Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#475569]">
            <Users className="h-4 w-4 text-[#0f2942]" />
            <span>Total Members</span>
          </div>
          <div className="num-tabular mt-2 text-2xl font-bold text-[#0f2942]">
            {cards.totalMembers}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#059669]">
            <CheckCircle2 className="h-4 w-4" />
            <span>Fully Paid</span>
          </div>
          <div className="num-tabular mt-2 text-2xl font-bold text-[#059669]">
            {cards.fullyPaidMembers}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#d97706]">
            <Clock className="h-4 w-4" />
            <span>Partially Paid</span>
          </div>
          <div className="num-tabular mt-2 text-2xl font-bold text-[#d97706]">
            {cards.partiallyPaidMembers}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#e11d48]">
            <AlertCircle className="h-4 w-4" />
            <span>Unpaid Members</span>
          </div>
          <div className="num-tabular mt-2 text-2xl font-bold text-[#e11d48]">
            {cards.unpaidMembers}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#475569]">
            <Award className="h-4 w-4 text-[#0d9488]" />
            <span>Confirmed Payouts</span>
          </div>
          <div className="num-tabular mt-2 text-2xl font-bold text-[#0f2942]">
            {cards.confirmedRecipients}
          </div>
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#475569]">
            <Wallet className="h-4 w-4 text-[#0f2942]" />
            <span>Commission Earned</span>
          </div>
          <div className="num-tabular mt-2 text-2xl font-bold text-[#0f2942]">
            {formatINRFromPaise(cards.totalCommissionEarnedPaise)}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
        <h2 className="text-sm font-semibold text-[#0f2942]">Quick Actions</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link
            to="/members?action=add"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#0f2942] hover:bg-slate-50"
          >
            <UserPlus className="h-4 w-4 text-[#0d9488]" />
            <span>Add Member</span>
          </Link>
          <Link
            to="/payments"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0d9488] px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <IndianRupee className="h-4 w-4" />
            <span>Record Payment</span>
          </Link>
          <Link
            to="/collections"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#0f2942] hover:bg-slate-50"
          >
            <CalendarDays className="h-4 w-4 text-[#0f2942]" />
            <span>View Collection</span>
          </Link>
          <Link
            to="/payouts"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#0f2942] hover:bg-slate-50"
          >
            <Wallet className="h-4 w-4 text-[#0f2942]" />
            <span>Manage Payout</span>
          </Link>
          <Link
            to="/reports"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#0f2942] hover:bg-slate-50"
          >
            <FileBarChart2 className="h-4 w-4 text-[#0f2942]" />
            <span>Generate Report</span>
          </Link>
        </div>
      </div>

      {/* Bottom Two Columns: Reminders + Recent Transactions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#d97706]" />
              <h2 className="text-base font-semibold text-[#0f2942]">
                Members Requiring Reminders
              </h2>
            </div>
            <Link
              to="/reminders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0d9488] hover:underline"
            >
              <span>Open Reminders</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {membersRequiringReminders.length === 0 ? (
            <p className="mt-4 text-sm text-[#475569]">
              All active members are paid up for this month.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {membersRequiringReminders.map((m) => (
                <div key={m.memberId} className="flex items-center justify-between py-3">
                  <div>
                    <Link
                      to={`/members/${m.memberId}`}
                      className="text-sm font-semibold text-[#0f172a] hover:text-[#0d9488]"
                    >
                      {m.fullName}
                    </Link>
                    <div className="text-xs text-[#475569]">
                      {m.memberCode} • {m.mobile}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="num-tabular text-sm font-bold text-[#e11d48]">
                        {formatINRFromPaise(m.pendingAmountPaise)}
                      </div>
                      <StatusBadge
                        variant={m.status === 'PARTIAL' ? 'partial' : 'unpaid'}
                        label={m.status === 'PARTIAL' ? 'Partial' : 'Unpaid'}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0f2942]">Recent Transactions</h2>
            <Link
              to="/payments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0d9488] hover:underline"
            >
              <span>All Payments</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-200 p-6 text-center">
              <p className="text-sm text-[#475569]">No financial transactions recorded yet.</p>
              <Link
                to="/payments"
                className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0d9488] px-4 py-2 text-xs font-semibold text-white"
              >
                <IndianRupee className="h-3.5 w-3.5" />
                <span>Record First Payment</span>
              </Link>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {recentTransactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="text-sm font-medium text-[#0f172a]">
                      {t.member ? t.member.fullName : t.description}
                    </div>
                    <div className="text-xs text-[#475569]">
                      {t.description} • {formatDateDDMMYYYY(t.occurredAt)}
                    </div>
                  </div>
                  <div className="num-tabular text-sm font-bold text-[#059669]">
                    {formatINRFromPaise(t.amountPaise)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
